/**
 * State of the room “Transkription” that is not part of the project. Two stores:
 *
 * - `transcription`: what the room remembers while a session is open (what was open last, where each recording
 *   stands, drafts of new lines, what the list on the left shows, which line is being edited). Cleared when the
 *   session switches (`resetRoomStores`), except for the drafts: they are typed text no one else holds.
 * - `transcriptionSettings`: how one likes to listen and read (span of the waveform, tempo, “Andere Spuren zeigen”).
 *   They hold across sessions and restarts on this machine (`readStored`/`writeStored`), so they cannot live in the
 *   store above, which goes back to its start with every session.
 *
 * Lines, notes, diary entries and context are project state (TanStack Query), the subject shown is the address
 * (`subject.ts`), the running playback is the `RecordingPlayer`. None of that is copied here.
 */
import { useStore } from "zustand";
import { createStore } from "zustand/vanilla";
import { createRoomStore, readStored, writeStored } from "../../platform/index.ts";
import type { TranscriptionSubjectSearch } from "./subject.ts";

/** How much time the waveform can show at once (“Ausschnitt”: 10 s, 30 s, 2 min), in ms, shortest first. */
export const WAVEFORM_SPAN_DURATIONS_MS: readonly number[] = [10_000, 30_000, 120_000];

/** The tempos the playback offers (“Tempo 0,5×” to “1,5×”), slowest first; 1 is the recording's own. */
export const PLAYBACK_RATES: readonly number[] = [0.5, 0.75, 1, 1.25, 1.5];

/** How long something a jump led to stays highlighted (a line after a search hit, a note opened from “Offen”). */
export const HIGHLIGHT_DURATION_MS = 2000;

/** The line being written in the row at the bottom (“Eingabezeile”), kept so it survives leaving the recording. */
export interface NewTranscriptLineDraft {
  /** Speaker label (“B1”); stays for the next line. */
  speaker: string;
  text: string;
  /**
   * The time mark the line will get: the point heard at the first key press, in ms from the start of the file.
   * `null` while nothing is typed, so the time follows the playback.
   */
  atMediaMs: number | null;
}

/**
 * What a jump led to and the room points out for a moment (`HIGHLIGHT_DURATION_MS`): a transcript line (`line`,
 * rolled to the middle of the list) or a note on the file (`sourceNote`, the focus goes to its checkbox).
 */
export type TranscriptionHighlight =
  | { kind: "transcriptLine"; transcriptLineId: string }
  | { kind: "sourceNote"; sourceNoteId: string };

/** What the room remembers while a session is open. */
export interface TranscriptionState {
  /**
   * What the room showed last, as the values of its address; `null` before anything was open. The room opens it again
   * when its address names nothing (the tab “Transkription” in the header).
   */
  lastSubjectSearch: TranscriptionSubjectSearch | null;
  /**
   * Where the playback stood in each recording when it was left, in ms from the start of the file, by the recording's
   * id. A recording opens there again; an address with `?at=` goes before it.
   */
  positionMediaMsBySourceId: Record<string, number>;
  /**
   * For a recording, by its id: the id of the other recording whose sound is heard with its picture (“Ton hören
   * von”). No entry: its own sound.
   */
  audioSourceIdBySourceId: Record<string, string>;
  /** The list on the left shows only recordings without lines (“2 noch ohne Zeilen” is pressed). */
  isShowingRecordingsWithoutTranscriptLinesOnly: boolean;
  /**
   * The diary transcription sheet shows the whole scan page instead of the entry's frame (“Ganze Scanseite zeigen”).
   */
  isShowingWholeScanPage: boolean;
  /** What stands in the field “Im Transkript suchen”; from two characters on the list shows hits. */
  listSearchText: string;
  /**
   * The draft in the row at the bottom, by the recording's id; no entry: speaker and text empty. Survives a session
   * switch.
   */
  newTranscriptLineDraftBySourceId: Record<string, NewTranscriptLineDraft>;
  /** The recording the dialog “Transkript importieren” is open for; `null`: closed. */
  transcriptImportSourceId: string | null;
  /** The transcript line being edited (“Zeile in Arbeit”); `null`: none. Esc then finishes it before it plays. */
  editedTranscriptLineId: string | null;
  /** What is pointed out for a moment; `null`: nothing. */
  highlight: TranscriptionHighlight | null;
  /**
   * The recording for which a new note is to be opened with its start at the point heard (“Notiz” in the sidebar of
   * the time axis led here); `null`: none asked for. The notes take it once (`takeNewNoteRequest`).
   */
  newNoteRequestSourceId: string | null;
  /**
   * How far the scan in the diary transcription sheet was scrolled, in px, by the diary entry's id; kept for the way
   * back.
   */
  scanScrollTopByDiaryEntryId: Record<string, number>;
}

/** What can happen in the room. */
export type TranscriptionEvent =
  /** A subject was opened: the room opens it again when the address names none. */
  | { type: "rememberSubject"; subjectSearch: TranscriptionSubjectSearch }
  /** The playback of a recording stood here as it was left, or is to start here when it opens. */
  | { type: "rememberPosition"; sourceId: string; positionMediaMs: number }
  /** Another recording's sound is chosen for a recording; `audioSourceId` equal to `sourceId`: its own again. */
  | { type: "setAudioSource"; sourceId: string; audioSourceId: string }
  /** “N noch ohne Zeilen” / “Alle zeigen” above the recordings. */
  | { type: "toggleRecordingsWithoutLinesOnly" }
  /** “Ganze Scanseite zeigen” in the diary transcription sheet. */
  | { type: "toggleWholeScanPage" }
  /** The search field of the list changed; the empty text ends the search. */
  | { type: "setListSearchText"; listSearchText: string }
  /** The draft of a recording's new line changed; `null`: the line was created or emptied (the speaker is kept). */
  | { type: "setNewTranscriptLineDraft"; sourceId: string; newTranscriptLineDraft: NewTranscriptLineDraft | null }
  /** “Transkript importieren…” for a recording: opens the dialog. */
  | { type: "openTranscriptImport"; sourceId: string }
  /** The import dialog is closed. */
  | { type: "closeTranscriptImport" }
  /** A line is taken up for editing, or (`null`) the line being edited is finished. */
  | { type: "editTranscriptLine"; transcriptLineId: string | null }
  /** A jump led to something that is to be pointed out. */
  | { type: "showHighlight"; highlight: TranscriptionHighlight }
  /** The moment of pointing out is over. */
  | { type: "endHighlight" }
  /** A new note is asked for from outside the notes. */
  | { type: "requestNewNote"; sourceId: string }
  /** The notes have opened the new note that was asked for. */
  | { type: "takeNewNoteRequest" }
  /** The scan of a diary entry was scrolled. */
  | { type: "rememberScanScroll"; diaryEntryId: string; scrollTop: number };

const START: TranscriptionState = {
  lastSubjectSearch: null,
  positionMediaMsBySourceId: {},
  audioSourceIdBySourceId: {},
  isShowingRecordingsWithoutTranscriptLinesOnly: false,
  isShowingWholeScanPage: false,
  listSearchText: "",
  newTranscriptLineDraftBySourceId: {},
  transcriptImportSourceId: null,
  editedTranscriptLineId: null,
  highlight: null,
  newNoteRequestSourceId: null,
  scanScrollTopByDiaryEntryId: {},
};

/** The transitions that only store a value from the event under an id. */
function stepRemembered(state: TranscriptionState, event: TranscriptionEvent): void {
  switch (event.type) {
    case "rememberSubject":
      state.lastSubjectSearch = event.subjectSearch;
      break;
    case "rememberPosition":
      state.positionMediaMsBySourceId[event.sourceId] = event.positionMediaMs;
      break;
    case "setAudioSource":
      if (event.audioSourceId === event.sourceId) delete state.audioSourceIdBySourceId[event.sourceId];
      else state.audioSourceIdBySourceId[event.sourceId] = event.audioSourceId;
      break;
    case "setNewTranscriptLineDraft":
      if (event.newTranscriptLineDraft)
        state.newTranscriptLineDraftBySourceId[event.sourceId] = event.newTranscriptLineDraft;
      else delete state.newTranscriptLineDraftBySourceId[event.sourceId];
      break;
    case "rememberScanScroll":
      state.scanScrollTopByDiaryEntryId[event.diaryEntryId] = event.scrollTop;
  }
}

/** The next state of the room after an event. */
export function step(state: TranscriptionState, event: TranscriptionEvent): void {
  switch (event.type) {
    case "toggleRecordingsWithoutLinesOnly":
      state.isShowingRecordingsWithoutTranscriptLinesOnly = !state.isShowingRecordingsWithoutTranscriptLinesOnly;
      break;
    case "toggleWholeScanPage":
      state.isShowingWholeScanPage = !state.isShowingWholeScanPage;
      break;
    case "setListSearchText":
      state.listSearchText = event.listSearchText;
      break;
    case "openTranscriptImport":
      state.transcriptImportSourceId = event.sourceId;
      break;
    case "closeTranscriptImport":
      state.transcriptImportSourceId = null;
      break;
    case "editTranscriptLine":
      state.editedTranscriptLineId = event.transcriptLineId;
      break;
    case "showHighlight":
      state.highlight = event.highlight;
      break;
    case "endHighlight":
      state.highlight = null;
      break;
    case "requestNewNote":
      state.newNoteRequestSourceId = event.sourceId;
      break;
    case "takeNewNoteRequest":
      state.newNoteRequestSourceId = null;
      break;
    default:
      stepRemembered(state, event);
  }
}

/** The store of the room “Transkription” for one open session. */
export const transcription = createRoomStore<TranscriptionState, TranscriptionEvent>(
  "transcription",
  START,
  step,
  ({ newTranscriptLineDraftBySourceId }) => ({ newTranscriptLineDraftBySourceId }),
);

/** How one likes to listen and read in the room, on this machine. */
export interface TranscriptionSettings {
  /** How much time the waveform shows (“Ausschnitt”), in ms: one of `WAVEFORM_SPAN_DURATIONS_MS`. */
  waveformSpanDurationMs: number;
  /** The tempo of the playback (“Tempo 1,0×”): one of `PLAYBACK_RATES`. */
  playbackRate: number;
  /** “Andere Spuren zeigen” is on: lines of other recordings, photos and diary entries stand between the own lines. */
  isShowingExternalTranscriptItems: boolean;
}

/** What can change the settings. */
export type TranscriptionSettingsEvent =
  /** “Ausschnitt” was chosen; a value that is not offered changes nothing. */
  | { type: "setWaveformSpan"; waveformSpanDurationMs: number }
  /** A tempo was chosen; a value that is not offered changes nothing. */
  | { type: "setPlaybackRate"; playbackRate: number }
  /** “Andere Spuren zeigen” was switched. */
  | { type: "toggleExternalTranscriptItems" };

/** Under which name the settings lie in `localStorage`. */
const SETTINGS_STORAGE_KEY = "feldspur.transcription.settings";

/** The settings before anyone chose: 30 s, the recording's own tempo, other tracks shown. */
export const DEFAULT_SETTINGS: TranscriptionSettings = {
  waveformSpanDurationMs: 30_000,
  playbackRate: 1,
  isShowingExternalTranscriptItems: true,
};

/**
 * The settings as they were stored; whatever is missing, damaged or no longer offered falls back to its default.
 *
 * @param storedSettings The text from `localStorage`, `null` for none.
 */
export function parseStoredSettings(storedSettings: string | null): TranscriptionSettings {
  let stored: Partial<TranscriptionSettings> = {};
  try {
    stored = (JSON.parse(storedSettings ?? "{}") as Partial<TranscriptionSettings> | null) ?? {};
  } catch {
    // damaged storage: the defaults apply
  }
  return {
    waveformSpanDurationMs: WAVEFORM_SPAN_DURATIONS_MS.includes(stored.waveformSpanDurationMs as number)
      ? (stored.waveformSpanDurationMs as number)
      : DEFAULT_SETTINGS.waveformSpanDurationMs,
    playbackRate: PLAYBACK_RATES.includes(stored.playbackRate as number)
      ? (stored.playbackRate as number)
      : DEFAULT_SETTINGS.playbackRate,
    isShowingExternalTranscriptItems:
      typeof stored.isShowingExternalTranscriptItems === "boolean"
        ? stored.isShowingExternalTranscriptItems
        : DEFAULT_SETTINGS.isShowingExternalTranscriptItems,
  };
}

/** The settings after an event. */
export function stepSettings(
  settings: TranscriptionSettings,
  event: TranscriptionSettingsEvent,
): TranscriptionSettings {
  switch (event.type) {
    case "setWaveformSpan":
      return WAVEFORM_SPAN_DURATIONS_MS.includes(event.waveformSpanDurationMs)
        ? { ...settings, waveformSpanDurationMs: event.waveformSpanDurationMs }
        : settings;
    case "setPlaybackRate":
      return PLAYBACK_RATES.includes(event.playbackRate) ? { ...settings, playbackRate: event.playbackRate } : settings;
    case "toggleExternalTranscriptItems":
      return { ...settings, isShowingExternalTranscriptItems: !settings.isShowingExternalTranscriptItems };
  }
}

const settingsStore = createStore<TranscriptionSettings>()(() => parseStoredSettings(readStored(SETTINGS_STORAGE_KEY)));

/**
 * The store of the room's settings, with the same three ways in as a room store: `send` an event (which also stores
 * the settings on this machine), `useValue` in a component, `get` outside React.
 */
export const transcriptionSettings = {
  /** Sends an event; the only way to change a setting. */
  send(event: TranscriptionSettingsEvent): void {
    settingsStore.setState(stepSettings(settingsStore.getState(), event), true);
    writeStored(SETTINGS_STORAGE_KEY, JSON.stringify(settingsStore.getState()));
  },
  /** Reads in a component via a selector. */
  useValue: <T>(select: (settings: TranscriptionSettings) => T): T => useStore(settingsStore, select),
  /** Reads outside React, for instance in a command's handler. */
  get: (): TranscriptionSettings => settingsStore.getState(),
};
