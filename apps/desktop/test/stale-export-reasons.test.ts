/**
 * What changed in a session since its last export (`apps/desktop/src/main/stale-export-reasons.ts`): transcripts and
 * clocks set by hand with what came of them, everything else as the steps of the change log.
 */
import { type ExportRecord, ProjectStore } from "@feldspur/core";
import { getNowIso } from "@feldspur/core/time";
import { beforeEach, describe, expect, it } from "vite-plus/test";
import { setDeviceOffsetByHand } from "../src/main/device-clock.ts";
import { getChangeLogReasons } from "../src/main/stale-export-reasons.ts";
import { addTranscriptLine } from "../src/main/recording-transcript.ts";

let store: ProjectStore;
let sessionId: string;
let sourceId: string;
let deviceId: string;

/** An export that ended when everything set up below was in it. */
const LAST_EXPORT = { exportedAt: "2020-01-01T00:00:00Z", tookDurationMs: 0 } as ExportRecord;

beforeEach(() => {
  store = ProjectStore.open(":memory:");
  sessionId = store.addSession({ title: "Wochenmarkt", date: "2026-09-14", extra: {} }).id;
  deviceId = store.addDevice({ sessionId, label: "Kamera Stativ", offsetBasis: "manual", clockOffsetMs: 165_000 }).id;
  sourceId = store.addSource({
    sessionId,
    deviceId,
    originalPath: "/x",
    sizeBytes: 1,
    metadata: {},
    kind: "video",
    fileName: "C0001.MP4",
    sha256: "1".padStart(64, "0"),
    durationMs: 600_000,
  }).id;
  return () => store.close();
});

const record = <T>(label: string, work: () => T): T => store.history.record(label, work);
const addLine = (text: string) =>
  record("Zeile angelegt", () => addTranscriptLine(store, sourceId, { atMediaMs: 1_000, speaker: "", text }));

describe("what changed since the last export", () => {
  /** Reads the reasons for everything after `setUp`: the set-up itself ends one millisecond before the export. */
  const getReasonsAfter = async (change: () => void) => {
    await new Promise((resolve) => setTimeout(resolve, 5));
    // To the millisecond like the change log: a finer time could lie after a step of the same millisecond.
    const exportedAt = getNowIso();
    change();
    return getChangeLogReasons(store, sessionId, { ...LAST_EXPORT, exportedAt });
  };

  it("counts the lines of a transcript as they came out, not the steps", async () => {
    // Given
    const keptLine = addLine("Äpfel");
    const deletedLine = addLine("Birnen");
    const sourceLabel = store.getSource(sourceId).label;

    // When: two lines new, one of them gone again; one reworded twice; one deleted
    const reasons = await getReasonsAfter(() => {
      addLine("Kirschen");
      const passingLine = addLine("Pflaumen");
      record("Zeile gelöscht", () => store.deleteTranscriptLine(passingLine.id));
      record("Zeile geändert", () => store.updateTranscriptLine(keptLine.id, { text: "Apfel" }));
      record("Zeile geändert", () => store.updateTranscriptLine(keptLine.id, { text: "Apfel!" }));
      record("Zeile gelöscht", () => store.deleteTranscriptLine(deletedLine.id));
    });

    // Then
    expect(reasons).toEqual([
      { kind: "transcriptLinesChanged", sourceLabel, addedLineCount: 1, changedLineCount: 1, removedLineCount: 1 },
    ]);
  });

  it("says how far a clock set by hand is off now and was, the newest change first", async () => {
    const reasons = await getReasonsAfter(() => {
      addLine("Kirschen");
      record("Uhr gestellt", () => setDeviceOffsetByHand(store, deviceId, 170_000));
      record("Uhr gestellt", () => setDeviceOffsetByHand(store, deviceId, 167_000));
    });
    expect(reasons).toEqual([
      { kind: "deviceClockChanged", deviceLabel: "Kamera Stativ", beforeOffsetMs: 165_000, nowOffsetMs: 167_000 },
      expect.objectContaining({ kind: "transcriptLinesChanged", addedLineCount: 1 }),
    ]);
  });

  it("names the step where a clock was not set by hand before or is not any more", async () => {
    const reasons = await getReasonsAfter(() => {
      record("Uhr gestellt", () => setDeviceOffsetByHand(store, deviceId, null));
    });
    expect(reasons).toEqual([
      { kind: "changeLogSteps", newestStep: expect.objectContaining({ label: "Uhr gestellt" }), stepCount: 1 },
    ]);
  });

  it("names a step that did something else besides", async () => {
    const reasons = await getReasonsAfter(() => {
      record("Mitschrift eingelesen", () => {
        addTranscriptLine(store, sourceId, { atMediaMs: 1_000, speaker: "", text: "Äpfel" });
        store.updateSession(sessionId, { place: "Nordstadt" });
      });
    });
    expect(reasons.map(({ kind }) => kind).toSorted()).toEqual(["changeLogSteps", "transcriptLinesChanged"]);
  });

  it("finds nothing to say where everything was taken back", async () => {
    const reasons = await getReasonsAfter(() => {
      const line = addLine("Kirschen");
      record("Zeile gelöscht", () => store.deleteTranscriptLine(line.id));
    });
    expect(reasons).toEqual([]);
  });

  it("names the four largest groups and counts the steps of the rest", async () => {
    const reasons = await getReasonsAfter(() => {
      for (const place of ["A", "B", "C", "D", "E", "F"])
        record(`Ort ${place}`, () => store.updateSession(sessionId, { place }));
    });
    expect(reasons).toHaveLength(5);
    expect(reasons.at(-1)).toEqual({ kind: "moreChangeLogSteps", stepCount: 2 });
  });
});
