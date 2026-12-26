/**
 * What changed in a session since its last export (`apps/desktop/src/main/stale-export-reasons.ts`): transcripts and
 * clocks set by hand with what came of them, everything else as the steps of the change log.
 */
import { type ExportRecord, ProjectStore } from "@feldspur/core";
import { beforeEach, describe, expect, it } from "vite-plus/test";
import { setDeviceOffsetByHand } from "../src/main/device-clock.ts";
import { getChangeLogReasons } from "../src/main/stale-export-reasons.ts";
import { addTranscriptLine } from "../src/main/recording-transcript.ts";

/** The times of an export; which steps it holds says its number, whatever the clock said. */
const LAST_EXPORT = { exportedAt: "2020-01-01T00:00:00Z", tookDurationMs: 0 } as ExportRecord;

let store: ProjectStore;
let sessionId: string;
let sourceId: string;
let deviceId: string;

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
    sourceKind: "video",
    fileName: "C0001.MP4",
    sha256: "1".padStart(64, "0"),
    durationMs: 600_000,
  }).id;
  return () => store.close();
});

describe("what changed since the last export", () => {
  /** Exports what is there, makes the change and reads the reasons. */
  const getReasonsAfter = (change: () => void, exportTimes: Partial<ExportRecord> = {}) => {
    const newestExportedStepNumber = store.history.getNewestLoggedStepNumber();
    change();
    return getChangeLogReasons(store, sessionId, { ...LAST_EXPORT, ...exportTimes, newestExportedStepNumber });
  };

  it("counts the lines of a transcript as they came out, not the steps", () => {
    // Given
    const keptLine = addLine("Äpfel");
    const deletedLine = addLine("Birnen");
    const sourceLabel = store.getSource(sourceId).label;

    // When: two lines new, one of them gone again; one reworded twice; one deleted
    const reasons = getReasonsAfter(() => {
      addLine("Kirschen");
      const passingLine = addLine("Pflaumen");
      record("Zeile gelöscht", () => store.deleteTranscriptLine(passingLine.id));
      record("Zeile geändert", () => store.updateTranscriptLine(keptLine.id, { text: "Apfel" }));
      record("Zeile geändert", () => store.updateTranscriptLine(keptLine.id, { text: "Apfel!" }));
      record("Zeile gelöscht", () => store.deleteTranscriptLine(deletedLine.id));
    });

    // Then
    expect(reasons).toEqual([
      {
        staleReasonKind: "transcriptLinesChanged",
        sourceLabel,
        addedLineCount: 1,
        changedLineCount: 1,
        removedLineCount: 1,
      },
    ]);
  });

  it("says how far a clock set by hand is off now and was, the newest change first", () => {
    const reasons = getReasonsAfter(() => {
      addLine("Kirschen");
      record("Uhr gestellt", () => setDeviceOffsetByHand(store, deviceId, 170_000));
      record("Uhr gestellt", () => setDeviceOffsetByHand(store, deviceId, 167_000));
    });
    expect(reasons).toEqual([
      {
        staleReasonKind: "deviceClockChanged",
        deviceLabel: "Kamera Stativ",
        beforeOffsetMs: 165_000,
        nowOffsetMs: 167_000,
      },
      expect.objectContaining({ staleReasonKind: "transcriptLinesChanged", addedLineCount: 1 }),
    ]);
  });

  it("names the step where a clock was not set by hand before or is not any more", () => {
    const reasons = getReasonsAfter(() => {
      record("Uhr gestellt", () => setDeviceOffsetByHand(store, deviceId, null));
    });
    expect(reasons).toEqual([
      {
        staleReasonKind: "changeLogSteps",
        newestStep: expect.objectContaining({ label: "Uhr gestellt" }),
        stepCount: 1,
      },
    ]);
  });

  it("names a step that did something else besides", () => {
    const reasons = getReasonsAfter(() => {
      record("Mitschrift eingelesen", () => {
        addTranscriptLine(store, sourceId, { atMediaMs: 1_000, speaker: "", text: "Äpfel" });
        store.updateSession(sessionId, { place: "Nordstadt" });
      });
    });
    expect(reasons.map(({ staleReasonKind }) => staleReasonKind).toSorted()).toEqual([
      "changeLogSteps",
      "transcriptLinesChanged",
    ]);
  });

  it("finds nothing to say where everything was taken back", () => {
    const reasons = getReasonsAfter(() => {
      const line = addLine("Kirschen");
      record("Zeile gelöscht", () => store.deleteTranscriptLine(line.id));
    });
    expect(reasons).toEqual([]);
  });

  it("names the four largest groups and counts the steps of the rest", () => {
    const reasons = getReasonsAfter(() => {
      for (const place of ["A", "B", "C", "D", "E", "F"])
        record(`Ort ${place}`, () => store.updateSession(sessionId, { place }));
    });
    expect(reasons).toHaveLength(5);
    expect(reasons.at(-1)).toEqual({ staleReasonKind: "moreChangeLogSteps", stepCount: 2 });
  });

  it.each`
    clock                                                    | exportedAt
    ${"set back since the export"}                           | ${"2100-01-01T00:00:00.000Z"}
    ${"set forward since the last change before the export"} | ${"2000-01-01T00:00:00.000Z"}
  `("goes by the order of the steps, not by a clock $clock", ({ exportedAt }) => {
    // Given a step that is in the export
    addLine("Äpfel");
    // When
    const changePlace = () => record("Ort geändert", () => store.updateSession(sessionId, { place: "Nordstadt" }));
    const reasons = getReasonsAfter(changePlace, { exportedAt });
    // Then only the step after it is named
    expect(reasons).toEqual([
      {
        staleReasonKind: "changeLogSteps",
        newestStep: expect.objectContaining({ label: "Ort geändert" }),
        stepCount: 1,
      },
    ]);
  });

  it.each`
    exportedAt                    | tookDurationMs               | reasonCount
    ${"2000-01-01T00:00:00.000Z"} | ${null}                      | ${2}
    ${"2100-01-01T00:00:00.000Z"} | ${null}                      | ${0}
    ${"2100-01-01T00:00:00.000Z"} | ${100 * 366 * 24 * 3600_000} | ${2}
  `(
    "goes by when an export from before began that does not say its steps: $exportedAt, took $tookDurationMs ms",
    ({ exportedAt, tookDurationMs, reasonCount }) => {
      // Two steps: the set-up above and this one.
      addLine("Äpfel");
      const lastExport = { exportedAt, tookDurationMs, newestExportedStepNumber: null } as ExportRecord;
      expect(getChangeLogReasons(store, sessionId, lastExport)).toHaveLength(reasonCount);
    },
  );
});

function addLine(text: string) {
  return record("Zeile angelegt", () => addTranscriptLine(store, sourceId, { atMediaMs: 1_000, speaker: "", text }));
}

function record<T>(label: string, work: () => T): T {
  return store.history.record(label, work);
}
