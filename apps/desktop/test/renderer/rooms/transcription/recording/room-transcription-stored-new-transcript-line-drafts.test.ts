// @vitest-environment happy-dom
/**
 * The begun texts of new transcript lines across a restart
 * (`apps/desktop/src/renderer/rooms/transcription/storedNewTranscriptLineDrafts.ts`).
 */
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { parseStoredNewTranscriptLineDrafts } from "../../../../../src/renderer/rooms/transcription/storedNewTranscriptLineDrafts.ts";

const DRAFT = { speaker: "B1", text: "Die kennt hier je", atMediaMs: 502_000 };

describe("begun texts of new lines", () => {
  beforeEach(() => localStorage.clear());

  it("are there again after a restart, until their line is created", async () => {
    // Given
    const store = await startStore();
    store.send({ type: "setNewTranscriptLineDraft", sourceId: "v2", newTranscriptLineDraft: DRAFT });
    // When, Then
    const restartedStore = await startStore();
    expect(restartedStore.get().newTranscriptLineDraftBySourceId).toEqual({ v2: DRAFT });
    // When the line is created, Then
    restartedStore.send({ type: "setNewTranscriptLineDraft", sourceId: "v2", newTranscriptLineDraft: null });
    expect((await startStore()).get().newTranscriptLineDraftBySourceId).toEqual({});
  });

  it("are not kept for a speaker alone", async () => {
    const store = await startStore();
    const newTranscriptLineDraft = { speaker: "B1", text: " ", atMediaMs: null };
    store.send({ type: "setNewTranscriptLineDraft", sourceId: "v2", newTranscriptLineDraft });
    expect((await startStore()).get().newTranscriptLineDraftBySourceId).toEqual({});
  });

  it("leave out what is damaged", () => {
    expect(parseStoredNewTranscriptLineDrafts(null)).toEqual({});
    expect(parseStoredNewTranscriptLineDrafts("null")).toEqual({});
    expect(parseStoredNewTranscriptLineDrafts("{no")).toEqual({});
    const stored = { v2: DRAFT, a1: { ...DRAFT, atMediaMs: "12" }, a2: { text: "x" }, a3: null, a4: 5 };
    expect(parseStoredNewTranscriptLineDrafts(JSON.stringify(stored))).toEqual({ v2: DRAFT });
  });
});

/** The room's store as a freshly started window has it. */
async function startStore() {
  vi.resetModules();
  return (await import("../../../../../src/renderer/rooms/transcription/store.ts")).transcription;
}
