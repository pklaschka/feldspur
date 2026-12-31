/**
 * The store of the room “Transkription” (`apps/desktop/src/renderer/rooms/transcription/store.ts`): what an event
 * makes of the room's state.
 */
import { produce } from "immer";
import { describe, expect, it } from "vite-plus/test";
import {
  applyTranscriptionEvent,
  transcription,
  type TranscriptionEvent,
} from "../../../../src/renderer/rooms/transcription/store.ts";

describe("state of the room “Transkription”", () => {
  it("keeps the point of each recording by its id", () => {
    const state = getStateAfter(
      { type: "rememberPosition", sourceId: "v2", positionMediaMs: 502_000 },
      { type: "rememberPosition", sourceId: "a1", positionMediaMs: 12 },
      { type: "rememberPosition", sourceId: "v2", positionMediaMs: 503_000 },
    );
    expect(state.positionMediaMsBySourceId).toEqual({ v2: 503_000, a1: 12 });
  });

  it("keeps the other recording heard with a recording, and forgets it when its own sound is chosen again", () => {
    const stateWithOtherAudioSource = getStateAfter({ type: "setAudioSource", sourceId: "v2", audioSourceId: "a1" });
    expect(stateWithOtherAudioSource.audioSourceIdBySourceId).toEqual({ v2: "a1" });
    const stateWithOwnAudioSource = produce(stateWithOtherAudioSource, (draft) =>
      applyTranscriptionEvent(draft, { type: "setAudioSource", sourceId: "v2", audioSourceId: "v2" }),
    );
    expect(stateWithOwnAudioSource.audioSourceIdBySourceId).toEqual({});
  });

  it("keeps the draft of a new line per recording until the line is created", () => {
    const newTranscriptLineDraft = { speaker: "B1", text: "Die kennt hier jeden beim Vor", atMediaMs: 502_000 };
    const withDraft = getStateAfter({ type: "setNewTranscriptLineDraft", sourceId: "v2", newTranscriptLineDraft });
    expect(withDraft.newTranscriptLineDraftBySourceId).toEqual({ v2: newTranscriptLineDraft });
    const created = produce(withDraft, (draft) =>
      applyTranscriptionEvent(draft, {
        type: "setNewTranscriptLineDraft",
        sourceId: "v2",
        newTranscriptLineDraft: null,
      }),
    );
    expect(created.newTranscriptLineDraftBySourceId).toEqual({});
  });

  it("opens the import dialog for a recording and closes it", () => {
    expect(
      getStateAfter({ type: "openRecordingTranscriptImport", sourceId: "v2" }).recordingTranscriptImportSourceId,
    ).toBe("v2");
    expect(
      getStateAfter(
        { type: "openRecordingTranscriptImport", sourceId: "v2" },
        { type: "closeRecordingTranscriptImport" },
      ).recordingTranscriptImportSourceId,
    ).toBeNull();
  });

  it("switches the filter of the recordings and the whole scan page, and keeps the search text", () => {
    const state = getStateAfter(
      { type: "toggleRecordingsWithoutTranscriptLinesOnly" },
      { type: "toggleWholeScanPage" },
      { type: "setTranscriptSearchQuery", transcriptSearchQuery: "Feuerwehr" },
    );
    expect(state.isShowingRecordingsWithoutTranscriptLinesOnly).toBe(true);
    expect(state.isShowingWholeScanPage).toBe(true);
    expect(state.transcriptSearchQuery).toBe("Feuerwehr");
  });

  it("names the line being edited, what is pointed out and the note asked for, each until it is over", () => {
    const state = getStateAfter(
      { type: "editTranscriptLine", transcriptLineId: "line-1" },
      { type: "showHighlight", highlight: { kind: "transcriptLine", transcriptLineId: "line-2" } },
      { type: "requestNewNote", sourceId: "v2" },
      { type: "rememberScanScroll", diaryEntryId: "e2", scrollTop: 140 },
      { type: "rememberSubject", subjectSearch: { source: "v2" } },
    );
    expect(state).toMatchObject({
      editedTranscriptLineId: "line-1",
      highlight: { kind: "transcriptLine", transcriptLineId: "line-2" },
      newNoteRequestSourceId: "v2",
      scanScrollTopByDiaryEntryId: { e2: 140 },
      lastSubjectSearch: { source: "v2" },
    });
    const over = [
      { type: "editTranscriptLine", transcriptLineId: null },
      { type: "endHighlight" },
      { type: "takeNewNoteRequest" },
    ] as const;
    expect(
      over.reduce((before, event) => produce(before, (draft) => applyTranscriptionEvent(draft, event)), state),
    ).toMatchObject({
      editedTranscriptLineId: null,
      highlight: null,
      newNoteRequestSourceId: null,
    });
  });
});

/** The room's state at the start of a session, after the events given. */
function getStateAfter(...events: TranscriptionEvent[]) {
  return events.reduce(
    (state, event) => produce(state, (draft) => applyTranscriptionEvent(draft, event)),
    transcription.get(),
  );
}
