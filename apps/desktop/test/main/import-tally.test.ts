/** Numbers for the message after collecting (issue #197, `apps/desktop/src/main/material/import-tally.ts`). */
import { describe, expect, it } from "vite-plus/test";
import { toPlainDateTimeMs } from "@feldspur/core/time";
import { getImportedFileWarnings, getScanTally } from "../../src/main/material/import-tally.ts";
import type { SourceView } from "../../src/shared/api/index.ts";

describe("remarks after collecting", () => {
  it("name the source a file became, found by its checksum, once per finding", () => {
    const sources = [createSourceView({ id: "a", sha256: "aaa" }), createSourceView({ id: "b", sha256: "bbb" })];
    expect(
      getImportedFileWarnings(sources, [
        { sha256: "bbb", fileName: "b.wav", warnings: ["durationUnreadable", "noTime"] },
        { sha256: "aaa", fileName: "a.mp4", warnings: [] },
      ]),
    ).toEqual([
      { sourceId: "b", fileName: "b.wav", warningKind: "durationUnreadable" },
      { sourceId: "b", fileName: "b.wav", warningKind: "noTime" },
    ]);
  });

  it("are said once for files with the same content, by the name of the first", () => {
    const sources = [createSourceView({ id: "a", sha256: "aaa" })];
    expect(
      getImportedFileWarnings(sources, [
        { sha256: "aaa", fileName: "a.wav", warnings: ["noTime"] },
        { sha256: "aaa", fileName: "a-copy.wav", warnings: ["noTime", "durationUnreadable"] },
      ]),
    ).toEqual([
      { sourceId: "a", fileName: "a.wav", warningKind: "noTime" },
      { sourceId: "a", fileName: "a-copy.wav", warningKind: "durationUnreadable" },
    ]);
  });
});

describe("message after collecting", () => {
  // Given: two new recordings, a new diary and an already existing recording from a third device
  const sources = [
    createSourceView({
      id: "v",
      sourceKind: "video",
      deviceId: "kamera",
      startPlainDateTimeMs: getPlainDateTimeMsAt("09:57"),
      endPlainDateTimeMs: getPlainDateTimeMsAt("10:57"),
      durationMs: 3_600_000,
    }),
    createSourceView({
      id: "a",
      sourceKind: "audio",
      deviceId: "rekorder",
      startPlainDateTimeMs: getPlainDateTimeMsAt("12:00"),
      endPlainDateTimeMs: getPlainDateTimeMsAt("13:42"),
      durationMs: 6_120_000,
    }),
    createSourceView({ id: "s", sourceKind: "diary", deviceId: "tagebuch" }),
    createSourceView({
      id: "alt",
      sourceKind: "audio",
      deviceId: "handy",
      startPlainDateTimeMs: getPlainDateTimeMsAt("07:00"),
      endPlainDateTimeMs: getPlainDateTimeMsAt("18:00"),
      durationMs: 1,
    }),
  ];

  it("counts only the newly added sources, devices without the diary, span and length as on the timeline", () => {
    expect(getScanTally(sources, new Set(["v", "a", "s"]))).toEqual({
      fileCountBySourceKind: { video: 1, audio: 1, diary: 1 },
      devices: 2,
      startPlainDateTimeMs: getPlainDateTimeMsAt("09:57"),
      endPlainDateTimeMs: getPlainDateTimeMsAt("13:42"),
      durationMs: 9_720_000,
    });
  });

  it("is empty if nothing new was added", () => {
    expect(getScanTally(sources, new Set())).toEqual({
      fileCountBySourceKind: {},
      devices: 0,
      startPlainDateTimeMs: null,
      endPlainDateTimeMs: null,
      durationMs: 0,
    });
  });
});

function getPlainDateTimeMsAt(plainTimeString: string) {
  return toPlainDateTimeMs(Temporal.PlainDate.from("2026-09-14").toPlainDateTime(plainTimeString));
}
function createSourceView(patch: Partial<SourceView>) {
  return {
    id: "x",
    sourceKind: "video",
    deviceId: "d1",
    startPlainDateTimeMs: null,
    endPlainDateTimeMs: null,
    durationMs: null,
    ...patch,
  } as SourceView;
}
