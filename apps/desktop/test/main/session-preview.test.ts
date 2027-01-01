/**
 * What the main process answers for the room “Vorschau” (`getSessionPreview`, `src/main/preview/session-preview.ts`): the key
 * that says whether something changed, where each line comes from, and what plays from which audio track.
 */
import { createHash } from "node:crypto";
import { ProjectStore, type MontageMode } from "@feldspur/core";
import { toMilliseconds, toPlainDateTimeMs } from "@feldspur/core/time";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { getSessionPreview } from "../../src/main/preview/session-preview.ts";

let store: ProjectStore;
let sessionId: string;

beforeEach(() => {
  // Given: two recorders at the same time, a photo, a PDF scan with an entry, and an entry without a scan
  store = ProjectStore.create(":memory:", { projectName: "Zoo" });
  sessionId = store.addSession({ title: "Zoo", date: "2026-09-14", episodes: true }).id;
  store.addDevice({ id: "d1", sessionId, label: "Rekorder 1", isReference: true, offsetBasis: "reference" });
  store.addDevice({ id: "d2", sessionId, label: "Rekorder 2" });
  addSource("a1", "audio", "eins.wav", { deviceId: "d1", plainTimeString: "10:00" });
  addSource("a2", "audio", "zwei.wav", { deviceId: "d2", plainTimeString: "10:05" });
  addSource("f1", "photo", "foto.jpg", { plainTimeString: "10:06" });
  addSource("t1", "diary", "tagebuch.pdf");
  store.addTranscriptLine({ sourceId: "a1", atMediaMs: 5000, speaker: "I", text: "Hallo" });
  store.addDiaryEntry({
    id: "e1",
    sessionId,
    frames: [{ sourceId: "t1" }],
    notedAtPlainDateTimeMs: at("10:08"),
    lookbackMs: toMilliseconds({ minutes: 3 }),
  });
  store.addDiaryEntry({
    id: "e2",
    sessionId,
    notedAtPlainDateTimeMs: at("10:09"),
    lookbackMs: 0,
    diaryEntryMode: "full",
    fullText: "Ohne Scan",
  });
});
afterEach(() => store.close());

describe("The answer for the room “Vorschau”", () => {
  it("keeps its key as long as nothing changed, and changes it with the text and with a frame", () => {
    const before = getSessionPreview(store, sessionId, "realtime");
    // Then: asked again without a change, the same key
    expect(getSessionPreview(store, sessionId, "realtime").contentKey).toBe(before.contentKey);

    // When: a line is corrected
    store.updateTranscriptLine(store.listTranscriptLines(sessionId)[0]!.id, { text: "Guten Tag" });
    const withNewText = getSessionPreview(store, sessionId, "realtime");
    // Then
    expect(withNewText.contentKey).not.toBe(before.contentKey);

    // When: only the frame of an entry moves, no word of it
    store.updateDiaryEntry("e1", {
      frames: [{ sourceId: "t1", scanPageIndex: 0, x: 0.2, y: 0, width: 0.5, height: 1 }],
    });
    const withMovedFrame = getSessionPreview(store, sessionId, "realtime");
    // Then: the picture is another one, so the key is too
    expect(withMovedFrame.contentKey).not.toBe(withNewText.contentKey);
  });

  it("says for every line where it comes from", () => {
    const { sessionTranscriptEntryOrigins } = getSessionPreview(store, sessionId, "realtime");
    expect(sessionTranscriptEntryOrigins).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: "episode", episodeNumber: 1, plainDateTimeMs: at("10:00") }),
        expect.objectContaining({ kind: "source", id: "a1", isPhoto: false }),
        expect.objectContaining({ kind: "source", id: "f1", isPhoto: true }),
        expect.objectContaining({ kind: "line", id: "a1", atMediaMs: 5000 }),
        expect.objectContaining({ kind: "diary", id: "e1" }),
        // An entry without a scan can be edited in the room “Transkription” as well.
        expect.objectContaining({ kind: "diary", id: "e2" }),
      ]),
    );
    // Then: the end of the montage has nothing to edit
    expect(sessionTranscriptEntryOrigins.at(-1)).toBeNull();
  });

  it("changes its key when only where a line comes from changed", () => {
    const before = getSessionPreview(store, sessionId, "realtime");
    // When: the entry without a scan is deleted and written again word for word
    const { id: _, ...diaryEntry } = store.listDiaryEntries(sessionId).find((candidate) => candidate.id === "e2")!;
    store.deleteDiaryEntry("e2");
    store.addDiaryEntry({ ...diaryEntry, id: "e3" });
    const after = getSessionPreview(store, sessionId, "realtime");
    // Then: it reads the same, but the pencil leads to another entry, so the room must take the new answer
    expect(after.bodyHtml).toBe(before.bodyHtml);
    expect(after.contentKey).not.toBe(before.contentKey);
  });

  it("marks the lines of exactly those files whose place is only assumed", () => {
    // Given: a camera whose clock is not synced, with a photo and a recording by that clock; and a scan of its own
    store.addDevice({ id: "d3", sessionId, label: "Kamera" });
    addSource("f3", "photo", "unsicher.jpg", { deviceId: "d3", plainTimeString: "10:02", clock: "device" });
    addSource("a3", "audio", "unsicher.wav", { deviceId: "d3", plainTimeString: "10:03", clock: "device" });
    addSource("t3", "diary", "seite.jpg", { deviceId: "d3", plainTimeString: "10:04", clock: "device" });
    const getMarkedSourceIds = () => {
      const { bodyHtml, sessionTranscriptEntryOrigins } = getSessionPreview(store, sessionId, "realtime");
      return bodyHtml
        .split('<li class="transcript-line ')
        .slice(1)
        .flatMap((lineHtml, lineIndex) => {
          const origin = sessionTranscriptEntryOrigins[lineIndex];
          return lineHtml.includes("Lage unsicher") && origin?.kind === "source" ? [origin.id] : [];
        });
    };
    // Then: photo and recording say so; the scan and the files placed by hand do not
    expect(getMarkedSourceIds().toSorted()).toEqual(["a3", "f3"]);

    // When: the clock of the camera is synced
    store.updateDevice("d3", { clockOffsetMs: 0, offsetBasis: "manual" });
    // Then: nothing is uncertain any more
    expect(getMarkedSourceIds()).toEqual([]);
  });

  it("tells pages of a PDF from imageRefs, and which audio track a recording is heard in", () => {
    const { imageRefs, audioTrackIndexBySourceId } = getSessionPreview(store, sessionId, "realtime");
    expect(imageRefs.map(({ sourceId, isPDF }) => [sourceId, isPDF])).toEqual([
      ["f1", false],
      ["t1", true],
    ]);
    // Then: track 0 is the mix
    expect(audioTrackIndexBySourceId).toEqual({ a1: 1, a2: 2 });
  });

  it("cuts by episodes only if the session forms episodes", () => {
    // Given: a photo an hour after the recordings
    addSource("f2", "photo", "spaet.jpg", { plainTimeString: "11:20" });
    const getDurationMs = (montageMode: MontageMode) =>
      getSessionPreview(store, sessionId, montageMode).montagePreview.durationMs;
    expect(getDurationMs("episodes")).toBeLessThan(getDurationMs("realtime"));

    // When: the session forms no episodes
    store.updateSession(sessionId, { episodes: false });
    // Then: there are no gaps to skip
    expect(getDurationMs("episodes")).toBe(getDurationMs("realtime"));
  });
});

/** Adds a file of a device; with a time of day it is placed there, in reference time or by the clock of its device. */
function addSource(
  id: string,
  sourceKind: "audio" | "photo" | "diary",
  fileName: string,
  {
    deviceId = null,
    plainTimeString,
    clock = "reference",
  }: { deviceId?: string | null; plainTimeString?: string; clock?: "reference" | "device" } = {},
): void {
  store.addSource({
    id,
    sessionId,
    deviceId,
    sourceKind,
    originalPath: `/Feld/${fileName}`,
    fileName,
    sizeBytes: 1,
    sha256: createHash("sha256").update(id).digest("hex"),
    durationMs: sourceKind === "audio" ? toMilliseconds({ minutes: 10 }) : null,
  });
  if (plainTimeString)
    store.addEvidence({
      sourceId: id,
      evidenceKind: clock === "reference" ? "manual" : "metadata",
      clock,
      plainDateTimeMs: at(plainTimeString),
      uncertaintyMs: 0,
      detail: "von Hand",
    });
}

function at(plainTimeString: string) {
  return toPlainDateTimeMs(
    Temporal.PlainDate.from("2026-09-14").toPlainDateTime(Temporal.PlainTime.from(plainTimeString)),
  );
}
