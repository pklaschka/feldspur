/**
 * What changed in a session since its last export (`apps/desktop/src/main/export/stale-export-reasons.ts`): transcripts,
 * clocks and every other part of the session with what came of the changes, never as the names of steps.
 */
import { type ExportRecord, ProjectStore } from "@feldspur/core";
import { beforeEach, describe, expect, it } from "vite-plus/test";
import { setDeviceOffsetByHand } from "../../../src/main/time-evidence/device-clock.ts";
import { getChangeLogReasons } from "../../../src/main/export/stale-export-reasons.ts";
import { addTranscriptLine } from "../../../src/main/session/recording-transcript.ts";

/** The times of an export; which steps it holds says its number, whatever the clock said. */
const LAST_EXPORT = { exportedAt: "2020-01-01T00:00:00Z", tookDurationMs: 0 } as ExportRecord;

/** The counts of a part of the session of which one row differs. */
const ONE_ITEM_CHANGED = { addedItemCount: 0, changedItemCount: 1, removedItemCount: 0 };

let store: ProjectStore;
let sessionId: string;
let sourceId: string;
let deviceId: string;

beforeEach(() => {
  store = ProjectStore.open(":memory:");
  sessionId = store.addSession({ title: "Wochenmarkt", date: "2026-09-14", extra: {} }).id;
  deviceId = store.addDevice({ sessionId, label: "Kamera Stativ", offsetBasis: "manual", clockOffsetMs: 165_000 }).id;
  sourceId = addSource(deviceId, "C0001.MP4");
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

  it("says of a clock that it is not set by hand any more", () => {
    const reasons = getReasonsAfter(() => {
      record("Uhr gestellt", () => setDeviceOffsetByHand(store, deviceId, null));
    });
    expect(reasons).toEqual([
      {
        staleReasonKind: "deviceClockChanged",
        deviceLabel: "Kamera Stativ",
        beforeOffsetMs: 165_000,
        nowOffsetMs: null,
      },
    ]);
  });

  it("counts the anchors that set a device clock as they came out, under that device", () => {
    // Given: a recorder that is the reference clock, and a recording of it
    const recorderId = store.addDevice({ sessionId, label: "Rekorder", isReference: true }).id;
    const recordingId = addSource(recorderId, "ZOOM0001.WAV");
    const addAnchor = (aAtMediaMs: number) =>
      store.addAnchor({
        sessionId,
        kind: "manual",
        a: { sourceId, atMediaMs: aAtMediaMs },
        b: { sourceId: recordingId, atMediaMs: 0 },
        uncertaintyMs: 100,
      });
    // When: two anchors are set and one of them is deleted again
    const reasons = getReasonsAfter(() => {
      record("Anker gesetzt", () => addAnchor(1_000));
      const passingAnchor = record("Anker gesetzt", () => addAnchor(2_000));
      record("Anker gelöscht", () => store.deleteAnchor(passingAnchor.id));
    });
    // Then: one line for the camera's clock; the reference clock is set by nothing
    expect(reasons).toEqual([
      {
        staleReasonKind: "deviceClockAnchorsChanged",
        deviceLabel: "Kamera Stativ",
        addedAnchorCount: 1,
        changedAnchorCount: 0,
        removedAnchorCount: 0,
      },
    ]);
  });

  it("counts an anchor between two recordings of the same device once", () => {
    const secondSourceId = addSource(deviceId, "C0002.MP4");
    const reasons = getReasonsAfter(() => {
      record("Anker gesetzt", () =>
        store.addAnchor({
          sessionId,
          kind: "manual",
          a: { sourceId, atMediaMs: 1_000 },
          b: { sourceId: secondSourceId, atMediaMs: 0 },
          uncertaintyMs: 100,
        }),
      );
    });
    expect(reasons).toEqual([
      expect.objectContaining({ staleReasonKind: "deviceClockAnchorsChanged", addedAnchorCount: 1 }),
    ]);
  });

  it("counts the rows of every other part of the session, however many steps it took", () => {
    const reasons = getReasonsAfter(() => {
      record("Ort geändert", () => store.updateSession(sessionId, { place: "Nordstadt" }));
      record("Ort geändert", () => store.updateSession(sessionId, { place: "Südstadt" }));
      record("Gerät umbenannt", () => store.updateDevice(deviceId, { label: "Kamera" }));
    });
    expect(reasons).toEqual([
      { staleReasonKind: "sessionPartChanged", sessionPart: "devices", ...ONE_ITEM_CHANGED },
      { staleReasonKind: "sessionPartChanged", sessionPart: "sessionDetails", ...ONE_ITEM_CHANGED },
    ]);
  });

  it("leaves what came with a new file to the count of files", () => {
    const reasons = getReasonsAfter(() => {
      record("Dateien eingesammelt", () => {
        const newSourceId = addSource(deviceId, "C0002.MP4");
        store.addEvidence({
          sourceId: newSourceId,
          evidenceKind: "manual",
          clock: "device",
          plainDateTimeMs: 0,
          atMediaMs: 0,
          uncertaintyMs: 0,
          detail: "",
        });
      });
    });
    expect(reasons).toEqual([]);
  });

  it("says of a recording's transcript nothing once the recording is gone from the session", () => {
    // Given: a second recording, so that the device stays when the first one goes
    addLine("Äpfel");
    addSource(deviceId, "C0002.MP4");
    const otherSessionId = store.addSession({ title: "Markthalle", date: "2026-09-15", extra: {} }).id;

    // When: a line is reworded, then the recording is removed with its transcript
    const removedSourceId = sourceId;
    const reasonsAfterRemoving = getReasonsAfter(() => {
      addLine("Birnen");
      record("Datei entfernt", () => store.deleteSource(removedSourceId));
    });
    // Then: the count of files tells of it
    expect(reasonsAfterRemoving).toEqual([]);

    // When: another recording gets a line and is then put into another session
    sourceId = addSource(deviceId, "C0003.MP4");
    const reasonsAfterMoving = getReasonsAfter(() => {
      addLine("Kirschen");
      record("Datei verschoben", () => store.rehomeSource(sourceId, otherSessionId, null));
    });
    // Then
    expect(reasonsAfterMoving).not.toContainEqual(
      expect.objectContaining({ staleReasonKind: "transcriptLinesChanged" }),
    );
  });

  it("leaves a file that came from another session to the count of files, like a collected one", () => {
    // Given: a recording in another session, with a device of its own
    const otherSessionId = store.addSession({ title: "Markthalle", date: "2026-09-15", extra: {} }).id;
    const movedSourceId = addSource(deviceId, "C0002.MP4");
    store.rehomeSource(movedSourceId, otherSessionId, null);
    // When: it moves into this one
    const reasons = getReasonsAfter(() => {
      record("Datei verschoben", () => store.rehomeSource(movedSourceId, sessionId, deviceId));
    });
    // Then: no “Gerät von …”, no changed file
    expect(reasons).toEqual([]);
  });

  it("counts the lines of a file that is new since the export", () => {
    const reasons = getReasonsAfter(() => {
      sourceId = record("Datei eingesammelt", () => addSource(deviceId, "C0002.MP4"));
      addLine("Kirschen");
    });
    const sourceLabel = store.getSource(sourceId).label;
    expect(reasons).toEqual([
      expect.objectContaining({ staleReasonKind: "transcriptLinesChanged", sourceLabel, addedLineCount: 1 }),
    ]);
  });

  it("says a step that changed several parts under each of them", () => {
    const reasons = getReasonsAfter(() => {
      record("Mitschrift eingelesen", () => {
        addTranscriptLine(store, sourceId, { atMediaMs: 1_000, speaker: "", text: "Äpfel" });
        store.updateSession(sessionId, { place: "Nordstadt" });
      });
    });
    expect(reasons.map(({ staleReasonKind }) => staleReasonKind).toSorted()).toEqual([
      "sessionPartChanged",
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

  it("names the detail of a file that changed, with the files it changed for", () => {
    // Given
    const secondSourceId = addSource(deviceId, "C0002.MP4");
    // When: two recordings get another volume, the second one also a description that is taken back
    const reasons = getReasonsAfter(() => {
      record("Lautstärke geändert", () => store.updateSource(secondSourceId, { volumeMode: "off" }));
      record("Lautstärke geändert", () => store.updateSource(sourceId, { volumeMode: "off" }));
      record("Beschreibung geändert", () => store.updateSource(secondSourceId, { imageDescription: "Stand" }));
      record("Beschreibung geändert", () => store.updateSource(secondSourceId, { imageDescription: "" }));
    });
    // Then
    expect(reasons).toEqual([
      { staleReasonKind: "fileDetailChanged", fileDetail: "volume", sourceLabels: ["V-01", "V-02"] },
    ]);
  });

  it("says nothing about working notes at files: no export holds them", () => {
    const reasons = getReasonsAfter(() => {
      record("Notiz angelegt", () => store.addSourceNote({ sourceId, text: "Nachfragen" }));
    });
    expect(reasons).toEqual([]);
  });

  it("names a fifth group instead of counting it", () => {
    const reasons = getReasonsAfter(changeFiveParts);
    expect(reasons).toHaveLength(5);
    expect(reasons).not.toContainEqual(expect.objectContaining({ staleReasonKind: "moreChangeLogSteps" }));
  });

  it("names the four largest groups and counts the steps of the rest", () => {
    const reasons = getReasonsAfter(() => {
      changeFiveParts();
      record("Lautstärke geändert", () => store.updateSource(sourceId, { volumeMode: "off" }));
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
    // Then only what the step after it changed is said
    expect(reasons).toEqual([
      { staleReasonKind: "sessionPartChanged", sessionPart: "sessionDetails", ...ONE_ITEM_CHANGED },
    ]);
  });

  it.each`
    exportedAt                    | tookDurationMs               | isAnythingSaid
    ${"2000-01-01T00:00:00.000Z"} | ${null}                      | ${true}
    ${"2100-01-01T00:00:00.000Z"} | ${null}                      | ${false}
    ${"2100-01-01T00:00:00.000Z"} | ${100 * 366 * 24 * 3600_000} | ${true}
  `(
    "goes by when an export from before began that does not say its steps: $exportedAt, took $tookDurationMs ms",
    ({ exportedAt, tookDurationMs, isAnythingSaid }) => {
      // Two steps: the set-up above and this one.
      addLine("Äpfel");
      const lastExport = { exportedAt, tookDurationMs, newestExportedStepNumber: null } as ExportRecord;
      expect(getChangeLogReasons(store, sessionId, lastExport).length > 0).toBe(isAnythingSaid);
    },
  );
});

/** Changes a transcript, a clock, the session, the devices and who was in the field. */
function changeFiveParts() {
  addLine("Kirschen");
  record("Uhr gestellt", () => setDeviceOffsetByHand(store, deviceId, 170_000));
  record("Ort geändert", () => store.updateSession(sessionId, { place: "Nordstadt" }));
  record("Ort geändert", () => store.updateSession(sessionId, { place: "Südstadt" }));
  const personId = record("Person hinzugefügt", () => store.addPerson({ name: "Ada" })).id;
  record("Gerät umbenannt", () => store.updateDevice(deviceId, { label: "Kamera" }));
  record("Person eingetragen", () => store.setPersonPresent(sessionId, personId, true));
}

function addSource(ofDeviceId: string, fileName: string): string {
  return store.addSource({
    sessionId,
    deviceId: ofDeviceId,
    originalPath: `/x/${fileName}`,
    sizeBytes: 1,
    metadata: {},
    sourceKind: "video",
    fileName,
    sha256: Buffer.from(fileName).toString("hex").padStart(64, "0"),
    durationMs: 600_000,
  }).id;
}

function addLine(text: string) {
  return record("Zeile angelegt", () => addTranscriptLine(store, sourceId, { atMediaMs: 1_000, speaker: "", text }));
}

function record<T>(label: string, work: () => T): T {
  return store.history.record(label, work);
}
