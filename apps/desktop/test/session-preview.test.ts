/**
 * What the main process answers for the room “Vorschau” (`getSessionPreview`, `src/main/session-preview.ts`): the key
 * that says whether something changed, where each line comes from, and what plays from which audio track.
 */
import { createHash } from "node:crypto";
import { ProjectStore } from "@feldspur/core";
import { toMilliseconds, toPlainDateTimeMs } from "@feldspur/core/time";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { getSessionPreview } from "../src/main/session-preview.ts";

let store: ProjectStore;
let sessionId: string;

const at = (plainTimeString: string) =>
  toPlainDateTimeMs(Temporal.PlainDate.from("2026-09-14").toPlainDateTime(Temporal.PlainTime.from(plainTimeString)));

/** Adds a file of a device; with a time of day it lies there, in reference time. */
function addSource(
  id: string,
  kind: "audio" | "photo" | "diary",
  fileName: string,
  { deviceId = null, plainTimeString }: { deviceId?: string | null; plainTimeString?: string } = {},
): void {
  store.addSource({
    id,
    sessionId,
    deviceId,
    kind,
    originalPath: `/Feld/${fileName}`,
    fileName,
    sizeBytes: 1,
    sha256: createHash("sha256").update(id).digest("hex"),
    durationMs: kind === "audio" ? toMilliseconds({ minutes: 10 }) : null,
  });
  if (plainTimeString)
    store.addEvidence({
      sourceId: id,
      kind: "manual",
      clock: "reference",
      plainDateTimeMs: at(plainTimeString),
      uncertaintyMs: 0,
      detail: "von Hand",
    });
}

beforeEach(() => {
  // Given: two recorders at the same time, a photo, a PDF scan with an entry, and an entry without a scan
  store = ProjectStore.create(":memory:", { name: "Zoo" });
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
    mode: "full",
    fullText: "Ohne Scan",
  });
});
afterEach(() => store.close());

describe("The answer for the room “Vorschau”", () => {
  it("keeps its key as long as nothing changed, and changes it with the text and with a frame", () => {
    const before = getSessionPreview(store, sessionId, false);
    // Then: asked again without a change, the same key
    expect(getSessionPreview(store, sessionId, false).contentKey).toBe(before.contentKey);

    // When: a line is corrected
    store.updateTranscriptLine(store.listTranscriptLines(sessionId)[0]!.id, { text: "Guten Tag" });
    const withNewText = getSessionPreview(store, sessionId, false);
    // Then
    expect(withNewText.contentKey).not.toBe(before.contentKey);

    // When: only the frame of an entry moves, no word of it
    store.updateDiaryEntry("e1", {
      frames: [{ sourceId: "t1", scanPageIndex: 0, x: 0.2, y: 0, width: 0.5, height: 1 }],
    });
    const withMovedFrame = getSessionPreview(store, sessionId, false);
    // Then: the picture is another one, so the key is too
    expect(withMovedFrame.contentKey).not.toBe(withNewText.contentKey);
  });

  it("says for every line where it comes from", () => {
    const { lineOrigins } = getSessionPreview(store, sessionId, false);
    expect(lineOrigins).toEqual(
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
    expect(lineOrigins.at(-1)).toBeNull();
  });

  it("tells pages of a PDF from pictures, and which audio track a recording is heard in", () => {
    const { pictures, audioTrackIndexBySourceId } = getSessionPreview(store, sessionId, false);
    expect(pictures.map(({ sourceId, isPDF }) => [sourceId, isPDF])).toEqual([
      ["f1", false],
      ["t1", true],
    ]);
    // Then: track 0 is the mix
    expect(audioTrackIndexBySourceId).toEqual({ a1: 1, a2: 2 });
  });

  it("cuts by episodes only if the session forms episodes", () => {
    // Given: a photo an hour after the recordings
    addSource("f2", "photo", "spaet.jpg", { plainTimeString: "11:20" });
    const getDurationMs = (isSkippingGaps: boolean) =>
      getSessionPreview(store, sessionId, isSkippingGaps).montagePreview.durationMs;
    expect(getDurationMs(true)).toBeLessThan(getDurationMs(false));

    // When: the session forms no episodes
    store.updateSession(sessionId, { episodes: false });
    // Then: there are no gaps to skip
    expect(getDurationMs(true)).toBe(getDurationMs(false));
  });
});
