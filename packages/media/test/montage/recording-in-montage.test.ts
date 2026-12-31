/**
 * Recordings that the montage leaves out, wholly or at their beginning, because nothing can be heard there
 * (`src/montage/recording-in-montage.ts`): the session transcript, the preview and the companion log still name them and say
 * why.
 */
import { ProjectStore, type Source } from "@feldspur/core";
import { toMilliseconds } from "@feldspur/core/time";
import { beforeEach, describe, expect, it } from "vite-plus/test";
import { formatCompanionLogCsv } from "../../src/export/documents/companion-log.ts";
import {
  createSessionTranscript,
  getSessionTranscriptOptions,
} from "../../src/session-transcript/session-transcript.ts";
import { getShortLine } from "../../src/viewer/short-line.ts";

const RECORDING_DURATION_MS = toMilliseconds({ minutes: 10 });
const SILENT_THROUGHOUT = [{ startMediaMs: 0, endMediaMs: RECORDING_DURATION_MS }];
const IDLE_TEXT = "Leerlauf (Stille oder ein gleichmäßiges Geräusch)";
const BEFORE_MONTAGE_TEXT = `Nicht im Montagevideo: Die Aufnahme liegt vor dessen Beginn und ist ${IDLE_TEXT}.`;

let store: ProjectStore;
let sessionId: string;

beforeEach(() => {
  store = ProjectStore.open(":memory:");
  sessionId = store.addSession({ title: "Wochenmarkt", date: "2026-09-14", episodes: true }).id;
  return () => store.close();
});

describe("a recording that the montage leaves out", () => {
  it("stands first in the session transcript, at its own time and with the reason", () => {
    // Given: a silent recording an hour before one that can be heard
    const silent = addRecording(9, SILENT_THROUGHOUT);
    const audible = addRecording(10, []);
    // When
    const { entries } = getTranscript();
    // Then
    const startEntries = entries.filter(({ kind }) => kind === "start");
    expect(startEntries.map(({ head }) => head)).toEqual([
      `Ton ${silent.label} beginnt`,
      `Ton ${audible.label} beginnt`,
    ]);
    expect(entries[0]).toMatchObject({ montageMs: 0, plainTimeString: "09:00:00" });
    expect(entries[0]!.body).toMatch(new RegExp(`${escapeRegExp(BEFORE_MONTAGE_TEXT)}$`));
    expect(startEntries[1]).not.toHaveProperty("montageOmissionText");
  });

  it("does not make the montage longer", () => {
    addRecording(10, []);
    const before = getTranscript();
    addRecording(9, SILENT_THROUGHOUT);
    const after = getTranscript();
    expect(after.plan.durationMs).toBe(before.plan.durationMs);
    expect(after.plan.segments[0]).toMatchObject({ kind: "episode" });
  });

  it("says its reason below its line in the preview", () => {
    addRecording(9, SILENT_THROUGHOUT);
    addRecording(10, []);
    const sessionTranscript = getTranscript();
    const shortLine = getShortLine(sessionTranscript, sessionTranscript.entries[0]!, new Map())!;
    expect(shortLine.body).toBe(BEFORE_MONTAGE_TEXT);
    expect(shortLine.details).not.toContain(BEFORE_MONTAGE_TEXT);
  });

  it("is named with the reason after the end of the montage as well", () => {
    addRecording(9, []);
    const silent = addRecording(10, SILENT_THROUGHOUT);
    const { entries, plan } = getTranscript();
    expect(entries.find(({ head }) => head === `Ton ${silent.label} beginnt`)).toMatchObject({
      montageMs: plan.durationMs,
      plainTimeString: "10:00:00",
      montageOmissionText: `Nicht im Montagevideo: Die Aufnahme liegt nach dessen Ende und ist ${IDLE_TEXT}.`,
    });
    expect(entries.at(-1)!.kind).toBe("end");
  });

  it("is named where only its beginning is left out, with the transcript line that lies there", () => {
    // Given: silent for the first five minutes, with a line that somebody wrote in the second
    const recording = addRecording(9, [{ startMediaMs: 0, endMediaMs: toMilliseconds({ minutes: 5 }) }]);
    store.addTranscriptLine({
      sourceId: recording.id,
      atMediaMs: toMilliseconds({ minutes: 1 }),
      speaker: "",
      text: "Regen am Fenster",
    });
    // When
    const { entries } = getTranscript();
    // Then
    expect(entries[0]).toMatchObject({
      plainTimeString: "09:00:00",
      montageOmissionText: `Das Montagevideo setzt erst später in der Aufnahme ein. Der Teil davor ist ${IDLE_TEXT}.`,
    });
    expect(entries[1]).toMatchObject({ montageMs: 0, plainTimeString: "09:01:00" });
    expect(entries[1]!.body).toContain("Regen am Fenster");
  });

  it("allows for a part that was taken out by hand", () => {
    const cutRecording = addRecording(9, []);
    addRecording(10, []);
    store.addEpisodeEdit({
      sourceId: cutRecording.id,
      fromMediaMs: 0,
      toMediaMs: RECORDING_DURATION_MS,
      mode: "exclude",
    });
    expect(getTranscript().entries[0]!.montageOmissionText).toBe(
      `Nicht im Montagevideo: Die Aufnahme liegt vor dessen Beginn und ist ${IDLE_TEXT} oder von Hand herausgenommen.`,
    );
  });

  it("is marked in the companion log", () => {
    const silent = addRecording(9, SILENT_THROUGHOUT);
    const audible = addRecording(10, []);
    const [head, ...rows] = formatCompanionLogCsv(store, getTranscript())
      .replace(/^\uFEFF/, "")
      .trim()
      .split("\r\n")
      .map((line) => line.split(";"));
    const column = head!.indexOf("Im Montagevideo ab (h:mm:ss)");
    expect(Object.fromEntries(rows.map((row) => [row[0], row[column]]))).toEqual({
      [silent.label]: "nicht enthalten, Grund im Einsatztranskript",
      [audible.label]: expect.stringMatching(/^0:00:\d\d$/),
    });
  });
});

function getTranscript() {
  return createSessionTranscript(store, sessionId, getSessionTranscriptOptions(store, sessionId, "episodes"));
}

/** A recording of ten minutes from the full hour on, with what the analysis took for idle time. */
function addRecording(startHour: number, idle: { startMediaMs: number; endMediaMs: number }[]): Source {
  const device = store.addDevice({ sessionId, label: `Rekorder ${startHour}`, isReference: startHour === 9 });
  const source = store.addSource({
    sessionId,
    deviceId: device.id,
    sourceKind: "audio",
    fileName: `REC_${startHour}.m4a`,
    originalPath: "/x",
    sizeBytes: 1,
    metadata: {},
    sha256: String(startHour).padStart(64, "0"),
    durationMs: RECORDING_DURATION_MS,
  });
  store.addEvidence({
    sourceId: source.id,
    evidenceKind: "manual",
    clock: "reference",
    uncertaintyMs: 1000,
    detail: "Von Hand",
    plainDateTimeMs: Date.UTC(2026, 8, 14, startHour),
  });
  store.saveAudioAnalysis({
    sourceId: source.id,
    envelope: new Uint8Array(),
    envelopeRate: 10,
    noiseFloorDb: -40,
    idle,
    loudInIdle: [],
    version: 1,
    analyzedAt: "2026-09-15T10:00:00.000Z",
  });
  return source;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
