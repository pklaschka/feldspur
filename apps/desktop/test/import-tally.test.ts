/** Numbers for the message after collecting (issue #197, `apps/desktop/src/main/import-tally.ts`). */
import { describe, expect, it } from "vite-plus/test";
import { tallyRows } from "../src/main/import-tally.ts";
import type { SourceRow } from "../src/shared/api.ts";

const t = (hhmm: string) => Date.parse(`2026-09-14T${hhmm}:00Z`);
const row = (p: Partial<SourceRow>) =>
  ({ id: "x", kind: "video", deviceId: "d1", startMs: null, endMs: null, durationMs: null, ...p }) as SourceRow;

describe("message after collecting", () => {
  // Given: two new recordings, a new diary and an already existing recording from a third device
  const rows = [
    row({ id: "v", kind: "video", deviceId: "kamera", startMs: t("09:57"), endMs: t("10:57"), durationMs: 3_600_000 }),
    row({
      id: "a",
      kind: "audio",
      deviceId: "rekorder",
      startMs: t("12:00"),
      endMs: t("13:42"),
      durationMs: 6_120_000,
    }),
    row({ id: "s", kind: "diary", deviceId: "tagebuch" }),
    row({ id: "alt", kind: "audio", deviceId: "handy", startMs: t("07:00"), endMs: t("18:00"), durationMs: 1 }),
  ];

  it("counts only the newly added sources, devices without the diary, span and length as on the timeline", () => {
    expect(tallyRows(rows, new Set(["v", "a", "s"]))).toEqual({
      kinds: { video: 1, audio: 1, diary: 1 },
      devices: 2,
      fromMs: t("09:57"),
      toMs: t("13:42"),
      durationMs: 9_720_000,
    });
  });

  it("is empty if nothing new was added", () => {
    expect(tallyRows(rows, new Set())).toEqual({ kinds: {}, devices: 0, fromMs: null, toMs: null, durationMs: 0 });
  });
});
