/**
 * State of the room “Transkription” that is not part of the project. Two stores:
 *
 * - `transcription`: what the room remembers while a session is open (what was open last, where each recording stands,
 *   drafts of new lines, what the list on the left shows, which line is being edited). Cleared when the session
 *   switches (`resetRoomStores`), except for the drafts: they are typed text no one else holds, and stay across
 *   restarts too (`storedNewTranscriptLineDrafts.ts`).
 * - `transcriptionSettings`: how one likes to listen and read (`transcriptionSettings.ts`). It holds across sessions
 *   and restarts on this machine (`readStored`/`writeStored`), so it cannot live in the store above, which goes back to
 *   its start with every session.
 *
 * Lines, notes, diary entries and context are project state (TanStack Query), the subject shown is the address
 * (`subject.ts`), the running playback is the `RecordingPlayer`. None of that is copied here.
 */
import { toMilliseconds } from "@feldspur/core/time";
import { useStore } from "zustand";
import { createStore } from "zustand/vanilla";
import { createRoomStore, readStored, writeStored } from "../../platform/index.ts";
import { readNewTranscriptLineDrafts, writeNewTranscriptLineDrafts } from "./storedNewTranscriptLineDrafts.ts";
import type { TranscriptionSubjectSearch } from "./subject/index.ts";
import {
  parseStoredSettings,
  applyTranscriptionSettingsEvent,
  type TranscriptionSettings,
  type TranscriptionSettingsEvent,
} from "./transcriptionSettings.ts";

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
 * A place in the room a jump can lead to and a search can find words in: a transcript line (`transcriptLine`), a note
 * on the file (`sourceNote`), the description of an image (`imageDescription`), the texts of a diary entry
 * (`diaryEntry`), or title and text of a file kept as context (`context`). Pointed out (`highlight`), it is tinted for
 * a moment (`HIGHLIGHT_DURATION_MS`); a line also rolls to the middle of the list, a note gets the focus on its
 * checkbox.
 */
export type TranscriptionPlace =
  | { kind: "transcriptLine"; transcriptLineId: string }
  | { kind: "sourceNote"; sourceNoteId: string }
  | { kind: "imageDescription"; imageSourceId: string }
  | { kind: "diaryEntry"; diaryEntryId: string }
  | { kind: "context"; contextKey: string };

/** The words a search found, and where: they are marked there, or selected in a field, until the next key or press. */
export interface TranscriptionSearchMark {
  foundIn: TranscriptionPlace;
  /** What was typed into the search. */
  searchQuery: string;
}

/** A picture of a sheet in the lightbox: where the lightbox opens. */
export interface TranscriptionLightboxPicture {
  /** The file the picture is of: a photo, a scan of the diary, an image kept as context. */
  sourceId: string;
  /** Which page of the file, from 0; an image has only the first. */
  scanPageIndex: number;
}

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
  /** The section “Fotos” of the list on the left shows a row per photo instead of the line that counts them. */
  isPhotoSectionExpanded: boolean;
  /** What stands in the field “Im Transkript suchen”; from two characters on the list shows hits. */
  transcriptSearchQuery: string;
  /**
   * The draft in the row at the bottom, by the recording's id; no entry: speaker and text empty. Survives a session
   * switch and, once it has a text, the restart.
   */
  newTranscriptLineDraftBySourceId: Record<string, NewTranscriptLineDraft>;
  /** The recording the dialog “Transkript importieren” is open for; `null`: closed. */
  recordingTranscriptImportSourceId: string | null;
  /**
   * The picture in the lightbox (“Groß ansehen”): the file and which of its pages the lightbox opens at; `null`: none.
   * Held by the room, not by the sheet, so the lightbox stays while the sheet below it changes (an original found
   * missing shows a note in the picture's place).
   */
  lightboxPicture: TranscriptionLightboxPicture | null;
  /** The transcript line being edited (“Zeile in Arbeit”); `null`: none. Esc then finishes it. */
  editedTranscriptLineId: string | null;
  /**
   * The recording a jump to another recording or a diary entry came from: “Zurück zu A-01” leads there
   * (`JumpOriginBar`); `null`: there is no way back to offer.
   */
  jumpOriginSourceId: string | null;
  /** What is pointed out for a moment; `null`: nothing. */
  highlight: TranscriptionPlace | null;
  /** The words of the search hit that was opened last; `null` once the work has gone on. */
  searchMark: TranscriptionSearchMark | null;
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
  | { type: "toggleRecordingsWithoutTranscriptLinesOnly" }
  /** “Ganze Scanseite zeigen” in the diary transcription sheet. */
  | { type: "toggleWholeScanPage" }
  /** The line “14 Motive, 3 beschrieben” of the list was pressed. */
  | { type: "togglePhotoSection" }
  /** A photo was opened: its row is to be in sight. */
  | { type: "expandPhotoSection" }
  /** The search field of the list changed; the empty text ends the search. */
  | { type: "setTranscriptSearchQuery"; transcriptSearchQuery: string }
  /** The draft of a recording's new line changed; `null`: the line was created or emptied (the speaker is kept). */
  | { type: "setNewTranscriptLineDraft"; sourceId: string; newTranscriptLineDraft: NewTranscriptLineDraft | null }
  /** “Transkript importieren…” for a recording: opens the dialog. */
  | { type: "openRecordingTranscriptImport"; sourceId: string }
  /** The import dialog is closed. */
  | { type: "closeRecordingTranscriptImport" }
  /** A click on a picture of a sheet, or “Groß ansehen”: the picture opens in the lightbox. */
  | { type: "openPictureLightbox"; lightboxPicture: TranscriptionLightboxPicture }
  /** The picture lightbox is closed. */
  | { type: "closePictureLightbox" }
  /** A line is taken up for editing, or (`null`) the line being edited is finished. */
  | { type: "editTranscriptLine"; transcriptLineId: string | null }
  /** A jump leads away from a recording: the way back to it is offered at the target. */
  | { type: "rememberJumpOrigin"; sourceId: string }
  /** “Rückweg ausblenden”. */
  | { type: "forgetJumpOrigin" }
  /** A jump led to something that is to be pointed out. */
  | { type: "showHighlight"; highlight: TranscriptionPlace }
  /** A search hit was opened: its place is pointed out and the words found in it are marked. */
  | { type: "showSearchHit"; searchMark: TranscriptionSearchMark }
  /** The work goes on: the words found need no marks any more. */
  | { type: "endSearchMark" }
  /** The moment of pointing out is over. */
  | { type: "endHighlight" }
  /** A new note is asked for from outside the notes. */
  | { type: "requestNewNote"; sourceId: string }
  /** The notes have opened the new note that was asked for. */
  | { type: "takeNewNoteRequest" }
  /** The scan of a diary entry was scrolled. */
  | { type: "rememberScanScroll"; diaryEntryId: string; scrollTop: number };

/** How long something a jump led to stays highlighted (a line after a search hit, a note opened from “Offen”). */
export const HIGHLIGHT_DURATION_MS = toMilliseconds({ seconds: 2 });

/** The state before anything was opened in a session: empty but for the drafts of the last run. */
const START_STATE: TranscriptionState = {
  lastSubjectSearch: null,
  positionMediaMsBySourceId: {},
  audioSourceIdBySourceId: {},
  isShowingRecordingsWithoutTranscriptLinesOnly: false,
  isShowingWholeScanPage: false,
  isPhotoSectionExpanded: false,
  transcriptSearchQuery: "",
  newTranscriptLineDraftBySourceId: readNewTranscriptLineDrafts(),
  recordingTranscriptImportSourceId: null,
  lightboxPicture: null,
  editedTranscriptLineId: null,
  jumpOriginSourceId: null,
  highlight: null,
  searchMark: null,
  newNoteRequestSourceId: null,
  scanScrollTopByDiaryEntryId: {},
};

/** The store of the room “Transkription” for one open session. */
export const transcription = createRoomStore<TranscriptionState, TranscriptionEvent>(
  "transcription",
  START_STATE,
  applyTranscriptionEvent,
  ({ newTranscriptLineDraftBySourceId }) => ({ newTranscriptLineDraftBySourceId }),
);

/** Under which name the settings lie in `localStorage`. */
const SETTINGS_STORAGE_KEY = "feldspur.transcription.settings";

/**
 * The store of the room's settings, with the same three ways in as a room store: `send` an event (which also stores
 * the settings on this machine), `useValue` in a component, `get` outside React.
 */
export const transcriptionSettings = {
  /** Sends an event; the only way to change a setting. */
  send(event: TranscriptionSettingsEvent): void {
    settingsStore.setState(applyTranscriptionSettingsEvent(settingsStore.getState(), event), true);
    writeStored(SETTINGS_STORAGE_KEY, JSON.stringify(settingsStore.getState()));
  },
  /** Reads in a component via a selector. */
  useValue: <T>(select: (settings: TranscriptionSettings) => T): T => useStore(settingsStore, select),
  /** Reads outside React, for instance in a command's handler. */
  get: (): TranscriptionSettings => settingsStore.getState(),
};

// For as long as the window is open.
transcription.subscribe(({ newTranscriptLineDraftBySourceId }, previousState) => {
  if (newTranscriptLineDraftBySourceId !== previousState.newTranscriptLineDraftBySourceId)
    writeNewTranscriptLineDrafts(newTranscriptLineDraftBySourceId);
});

const settingsStore = createStore<TranscriptionSettings>()(() => parseStoredSettings(readStored(SETTINGS_STORAGE_KEY)));

/** The next state of the room after an event. */
export function applyTranscriptionEvent(state: TranscriptionState, event: TranscriptionEvent): void {
  switch (event.type) {
    case "toggleRecordingsWithoutTranscriptLinesOnly":
      state.isShowingRecordingsWithoutTranscriptLinesOnly = !state.isShowingRecordingsWithoutTranscriptLinesOnly;
      break;
    case "toggleWholeScanPage":
      state.isShowingWholeScanPage = !state.isShowingWholeScanPage;
      break;
    case "togglePhotoSection":
      state.isPhotoSectionExpanded = !state.isPhotoSectionExpanded;
      break;
    case "expandPhotoSection":
      state.isPhotoSectionExpanded = true;
      break;
    case "setTranscriptSearchQuery":
      state.transcriptSearchQuery = event.transcriptSearchQuery;
      break;
    case "openRecordingTranscriptImport":
      state.recordingTranscriptImportSourceId = event.sourceId;
      break;
    case "closeRecordingTranscriptImport":
      state.recordingTranscriptImportSourceId = null;
      break;
    case "editTranscriptLine":
      state.editedTranscriptLineId = event.transcriptLineId;
      break;
    case "rememberJumpOrigin":
      state.jumpOriginSourceId = event.sourceId;
      break;
    case "forgetJumpOrigin":
      state.jumpOriginSourceId = null;
      break;
    case "showHighlight":
      state.highlight = event.highlight;
      break;
    case "showSearchHit":
      state.highlight = event.searchMark.foundIn;
      state.searchMark = event.searchMark;
      break;
    case "endSearchMark":
      state.searchMark = null;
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
      applyRememberingEvent(state, event);
  }
}

/**
 * The part of `applyTranscriptionEvent` for the events that only store a value: the lightbox picture, and what is kept
 * under an id.
 */
function applyRememberingEvent(state: TranscriptionState, event: TranscriptionEvent): void {
  switch (event.type) {
    case "openPictureLightbox":
      state.lightboxPicture = event.lightboxPicture;
      break;
    case "closePictureLightbox":
      state.lightboxPicture = null;
      break;
    case "rememberSubject":
      state.lastSubjectSearch = event.subjectSearch;
      // Back at the recording, whichever way: there is nowhere to go back to any more.
      if (event.subjectSearch.source === state.jumpOriginSourceId) state.jumpOriginSourceId = null;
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
