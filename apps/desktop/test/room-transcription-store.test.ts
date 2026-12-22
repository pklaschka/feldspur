/**
 * The stores of the room “Transkription” (`apps/desktop/src/renderer/rooms/transcription/store.ts`): what an event
 * makes of the room's state, and the settings that hold across restarts.
 */
import { produce } from "immer";
import { describe, expect, it } from "vite-plus/test";
import {
  DEFAULT_SETTINGS,
  parseStoredSettings,
  PLAYBACK_RATES,
  step,
  stepSettings,
  transcription,
  WAVEFORM_SPAN_DURATIONS_MS,
  type TranscriptionEvent,
} from "../src/renderer/rooms/transcription/store.ts";

/** The room's state at the start of a session, after the events given. */
const getStateAfter = (...events: TranscriptionEvent[]) =>
  events.reduce((state, event) => produce(state, (draft) => step(draft, event)), transcription.get());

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
      step(draft, { type: "setAudioSource", sourceId: "v2", audioSourceId: "v2" }),
    );
    expect(stateWithOwnAudioSource.audioSourceIdBySourceId).toEqual({});
  });

  it("keeps the draft of a new line per recording until the line is created", () => {
    const newTranscriptLineDraft = { speaker: "B1", text: "Die kennt hier jeden beim Vor", atMediaMs: 502_000 };
    const withDraft = getStateAfter({ type: "setNewTranscriptLineDraft", sourceId: "v2", newTranscriptLineDraft });
    expect(withDraft.newTranscriptLineDraftBySourceId).toEqual({ v2: newTranscriptLineDraft });
    const created = produce(withDraft, (draft) =>
      step(draft, { type: "setNewTranscriptLineDraft", sourceId: "v2", newTranscriptLineDraft: null }),
    );
    expect(created.newTranscriptLineDraftBySourceId).toEqual({});
  });

  it("opens the import dialog for a recording and closes it", () => {
    expect(getStateAfter({ type: "openTranscriptImport", sourceId: "v2" }).transcriptImportSourceId).toBe("v2");
    expect(
      getStateAfter({ type: "openTranscriptImport", sourceId: "v2" }, { type: "closeTranscriptImport" })
        .transcriptImportSourceId,
    ).toBeNull();
  });

  it("switches the filter of the recordings and the whole scan page, and keeps the search text", () => {
    const state = getStateAfter(
      { type: "toggleRecordingsWithoutLinesOnly" },
      { type: "toggleWholeScanPage" },
      { type: "setListSearchText", listSearchText: "Feuerwehr" },
    );
    expect(state.isShowingRecordingsWithoutTranscriptLinesOnly).toBe(true);
    expect(state.isShowingWholeScanPage).toBe(true);
    expect(state.listSearchText).toBe("Feuerwehr");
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
    expect(over.reduce((before, event) => produce(before, (draft) => step(draft, event)), state)).toMatchObject({
      editedTranscriptLineId: null,
      highlight: null,
      newNoteRequestSourceId: null,
    });
  });
});

describe("settings of the room “Transkription”", () => {
  it("start with 30 s, the recording's own tempo and other tracks shown", () => {
    expect(parseStoredSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(DEFAULT_SETTINGS).toEqual({
      waveformSpanDurationMs: 30_000,
      playbackRate: 1,
      isShowingExternalTranscriptItems: true,
    });
  });

  it("read what was stored, and fall back per setting on what is damaged or no longer offered", () => {
    expect(
      parseStoredSettings(
        '{"waveformSpanDurationMs":120000,"playbackRate":0.75,"isShowingExternalTranscriptItems":false}',
      ),
    ).toEqual({ waveformSpanDurationMs: 120_000, playbackRate: 0.75, isShowingExternalTranscriptItems: false });
    expect(
      parseStoredSettings('{"waveformSpanDurationMs":7,"playbackRate":3,"isShowingExternalTranscriptItems":"no"}'),
    ).toEqual(DEFAULT_SETTINGS);
    expect(parseStoredSettings("{broken")).toEqual(DEFAULT_SETTINGS);
    expect(parseStoredSettings("null")).toEqual(DEFAULT_SETTINGS);
  });

  it("take every span and tempo that is offered, and nothing else", () => {
    for (const waveformSpanDurationMs of WAVEFORM_SPAN_DURATIONS_MS)
      expect(stepSettings(DEFAULT_SETTINGS, { type: "setWaveformSpan", waveformSpanDurationMs })).toMatchObject({
        waveformSpanDurationMs,
      });
    for (const playbackRate of PLAYBACK_RATES)
      expect(stepSettings(DEFAULT_SETTINGS, { type: "setPlaybackRate", playbackRate })).toMatchObject({ playbackRate });
    expect(stepSettings(DEFAULT_SETTINGS, { type: "setWaveformSpan", waveformSpanDurationMs: 1 })).toBe(
      DEFAULT_SETTINGS,
    );
    expect(stepSettings(DEFAULT_SETTINGS, { type: "setPlaybackRate", playbackRate: 2 })).toBe(DEFAULT_SETTINGS);
  });

  it("switch “Andere Spuren zeigen”", () => {
    expect(
      stepSettings(DEFAULT_SETTINGS, { type: "toggleExternalTranscriptItems" }).isShowingExternalTranscriptItems,
    ).toBe(false);
  });
});
