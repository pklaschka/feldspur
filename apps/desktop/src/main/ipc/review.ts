/**
 * IPC calls for reviewing and transcribing: episodes, transcript, notes, diary and context.
 *
 * Counterparts in the UI (`apps/desktop/src/renderer/`): episodes and waveforms in the room “Zeitachse”
 * (`rooms/timeline/EpisodeTrack.tsx`, `WaveformStrip.tsx`); transcript, work notes, diary and context in the room
 * “Transkription” (`rooms/transcription/`). The rules live in `../episodes.ts`,
 * `../transcript.ts`, `../notes.ts`, `../diary.ts` and `../context.ts`.
 */
import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import { dialog } from "electron";
import { contextKey, type ProjectStore } from "@feldspur/core";
import { FINE_MAX_PEAK_SAMPLE_RATE, parseTranscript, readPeaks, TRANSCRIPT_EXTENSIONS } from "@feldspur/media";
import {
  IPC,
  type ContextDetails,
  type DiaryPatch,
  type EpisodeEdge,
  type FeldspurApi,
  type PageNumberingInput,
  type Region,
  type TranscriptImportMode,
  type TranscriptPatch,
  type SourceNoteInput,
} from "../../shared/api.ts";
import {
  getContextLocation,
  getContextName,
  getContextPosition,
  createContextText,
  moveContext,
  setContext,
  setContextDetails,
  setEntryRefs,
  sortContextByPage,
} from "../context.ts";
import { getNativeText } from "../native-texts.ts";
import { handle } from "./handle.ts";
import { addRegion, createEntry, deleteEntry, moveRegion, patchEntry, removeRegion, setRegionPage } from "../diary.ts";
import { setPageNumbering } from "../edits.ts";
import { parsePlainTimeStringNear, getSessionPlainDateTimeRange } from "../typed-times.ts";
import { addNote, deleteNote, updateNote } from "../notes.ts";
import { addLine, deleteLine, importLines, updateLine } from "../transcript.ts";
import { addEpisodeAround, moveEpisodeEdge, getTimelineEnvelopes } from "../episodes.ts";
import { getSessionView } from "../view.ts";
import { getParentWindow, requireStore, requireStillOpen } from "../state.ts";
import { NOTIFYING_STEP } from "../../shared/steps.ts";
import { handleUndoableChange, handleSessionChange } from "./undoable.ts";
import { defineErrors, type ErrorsOf, state } from "@feldspur/core/errors";

const E = defineErrors("main/ipc/review", {
  notDiaryPage: state(),
  noSoundTrack: state<{ label: string }>(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type ReviewIpcErrors = ErrorsOf<typeof E>;

/**
 * Margin note of a diary page: the noted-at time of its first entry. If the page has none yet, one is created covering
 * the whole page (frame without dimensions). An empty time withdraws the noted-at time. Returns the session id.
 */
function setDiaryNote(store: ProjectStore, sourceId: string, notePlainTimeString: string): string {
  const source = store.getSource(sourceId);
  if (source.kind !== "diary") throw E.notDiaryPage();
  const session = store.getSession(source.sessionId);
  const entries = store
    .listDiaryEntries(session.id)
    .filter((diaryEntry) => diaryEntry.regions.some((region) => region.sourceId === sourceId));
  const notedAtPlainDateTimeMs = notePlainTimeString.trim()
    ? parsePlainTimeStringNear(session.date, notePlainTimeString, getSessionPlainDateTimeRange(store, session.id), {
        seconds: false,
      })
    : null;
  const first = entries[0];
  if (first) store.updateDiaryEntry(first.id, { notedAtPlainDateTimeMs });
  else if (notedAtPlainDateTimeMs !== null)
    store.addDiaryEntry({ sessionId: session.id, regions: [{ sourceId }], notedAtPlainDateTimeMs });
  return session.id;
}

/** Registers the calls for reviewing and transcribing, one group after the other. */
export function registerReviewIpc(): void {
  registerEpisodeIpc();
  registerTranscriptAndNoteIpc();
  registerDiaryIpc();
  registerContextIpc();
}

/** Episodes adjusted by hand, and the envelopes for the timeline. */
function registerEpisodeIpc(): void {
  handleSessionChange(
    IPC.moveEpisodeEdge,
    "Episodengrenze verschoben",
    (store, sessionId: string, edge: EpisodeEdge, edgePlainDateTimeMs: number, movedEdgePlainDateTimeMs: number) => {
      moveEpisodeEdge(store, sessionId, edge, edgePlainDateTimeMs, movedEdgePlainDateTimeMs);
      return sessionId;
    },
  );
  handleSessionChange(
    IPC.addEpisodeAround,
    "Mini-Episode angelegt",
    (store, sessionId: string, plainDateTimeMs: number) => {
      addEpisodeAround(store, sessionId, plainDateTimeMs);
      return sessionId;
    },
  );
  handleSessionChange(IPC.resetEpisodes, "Episoden zurückgesetzt", (store, sessionId: string) => {
    store.clearEpisodeEdits(sessionId);
    return sessionId;
  });
  handle(IPC.getEnvelopes, (_event, sessionId: string) => getTimelineEnvelopes(requireStore(), sessionId));
}

/**
 * Imports a transcript file into a recording; without a path, the file is asked with the system's dialog. Only the
 * writing part is an undo step; file dialog and parsing come before it.
 *
 * @returns null if the dialog was cancelled.
 */
async function importTranscript(
  sourceId: string,
  options: { mode: TranscriptImportMode; path?: string },
): ReturnType<FeldspurApi["importTranscript"]> {
  const store = requireStore();
  let path = options.path;
  if (!path) {
    const dialogResult = await dialog.showOpenDialog(getParentWindow(), {
      title: getNativeText("importTranscript"),
      properties: ["openFile"],
      filters: [{ name: getNativeText("transcriptFiles"), extensions: TRANSCRIPT_EXTENSIONS }],
    });
    if (dialogResult.canceled || !dialogResult.filePaths[0]) return null;
    path = dialogResult.filePaths[0];
  }
  const lines = parseTranscript(await readFile(path, "utf8"), basename(path));
  requireStillOpen(store);
  const label = options.mode === "replace" ? "Mitschrift ersetzt" : "Transkript importiert";
  const imported = store.history.record(label, () => importLines(store, sourceId, lines, options.mode));
  return { sessionView: getSessionView(store, imported.sessionId), count: imported.count, dropped: imported.dropped };
}

/** Transcript lines, the waveform to transcribe along, and work notes on the files. */
function registerTranscriptAndNoteIpc(): void {
  handleUndoableChange(
    IPC.addTranscriptLine,
    "Zeile angelegt",
    (_event, sourceId: string, line: { atMediaMs: number; speaker: string; text: string }) => {
      const store = requireStore();
      const addedLine = addLine(store, sourceId, line);
      return { sessionView: getSessionView(store, store.getSource(sourceId).sessionId), lineId: addedLine.id };
    },
  );
  handleSessionChange(IPC.updateTranscriptLine, "Zeile geändert", (store, lineId: string, patch: TranscriptPatch) =>
    updateLine(store, lineId, patch),
  );
  handleSessionChange(IPC.deleteTranscriptLine, "Zeile gelöscht", (store, lineId: string) => deleteLine(store, lineId));

  handleSessionChange(IPC.addSourceNote, "Notiz angelegt", (store, sourceId: string, note: SourceNoteInput) =>
    addNote(store, sourceId, note),
  );
  handleSessionChange(IPC.updateSourceNote, "Notiz geändert", (store, noteId: string, patch: SourceNoteInput) =>
    updateNote(store, noteId, patch),
  );
  handleSessionChange(IPC.deleteSourceNote, NOTIFYING_STEP.noteDeleted, (store, noteId: string) =>
    deleteNote(store, noteId),
  );
  handle(IPC.getWaveformPeaks, (_event, sourceId: string, fromMediaMs: number, toMediaMs: number, buckets: number) => {
    const source = requireStore().getSource(sourceId);
    if (source.kind !== "audio" && source.kind !== "video") throw E.noSoundTrack({ label: source.label });
    // The UI draws these peaks column by column (fine alignment down to a fifth of a second): decoded as finely as
    // the columns ask for, not capped at the rate that is enough for comparing.
    return readPeaks(source.originalPath, fromMediaMs, toMediaMs, buckets, {
      maxSampleRate: FINE_MAX_PEAK_SAMPLE_RATE,
    });
  });

  handle(IPC.importTranscript, (_event, sourceId: string, options: { mode: TranscriptImportMode; path?: string }) =>
    importTranscript(sourceId, options),
  );
}

/** Diary: margin note, entries with frames, page numbering. */
function registerDiaryIpc(): void {
  handleSessionChange(
    IPC.setDiaryNote,
    "Randnotiz eingetragen",
    (store, sourceId: string, notePlainTimeString: string) => setDiaryNote(store, sourceId, notePlainTimeString),
  );

  handleUndoableChange(IPC.createDiaryEntry, "Tagebucheintrag angelegt", (_event, sourceId: string, region: Region) => {
    const store = requireStore();
    const createdEntry = createEntry(store, sourceId, region);
    return { sessionView: getSessionView(store, createdEntry.sessionId), entryId: createdEntry.entry.id };
  });
  handleSessionChange(
    IPC.addDiaryRegion,
    "Rahmen ergänzt",
    (store, entryId: string, sourceId: string, region: Region) => addRegion(store, entryId, sourceId, region),
  );
  handleSessionChange(IPC.removeDiaryRegion, "Rahmen entfernt", (store, entryId: string, index: number) =>
    removeRegion(store, entryId, index),
  );
  handleSessionChange(
    IPC.moveDiaryRegion,
    "Rahmen verschoben",
    (store, entryId: string, index: number, region: Region) => moveRegion(store, entryId, index, region),
  );
  handleSessionChange(
    IPC.setDiaryRegionPage,
    "Seitenzahl geändert",
    (store, entryId: string, index: number, pageNo: number | null) => setRegionPage(store, entryId, index, pageNo),
  );
  handleSessionChange(IPC.deleteDiaryEntry, NOTIFYING_STEP.diaryEntryDeleted, (store, entryId: string) =>
    deleteEntry(store, entryId),
  );
  handleSessionChange(IPC.patchDiaryEntry, "Tagebucheintrag geändert", (store, entryId: string, patch: DiaryPatch) =>
    patchEntry(store, entryId, patch),
  );

  handleSessionChange(IPC.setPageNumbering, "Seitenzählung geändert", (store, items: PageNumberingInput[]) =>
    setPageNumbering(store, items),
  );
}

/**
 * The label of the step that changes an entry's references to context items: the one item set or removed, or just
 * that the references changed.
 */
function getDiaryEntryContextRefsStepLabel(
  store: ProjectStore,
  entryId: string,
  contextRefs: readonly string[],
): string {
  const refsBefore = store.getDiaryEntry(entryId).contextRefs;
  const addedRefs = contextRefs.filter((contextRef) => !refsBefore.includes(contextRef));
  const removedRefs = refsBefore.filter((contextRef) => !contextRefs.includes(contextRef));
  const getName = (contextRef: string) => {
    try {
      return getContextName(store, contextRef);
    } catch {
      return "?";
    }
  };
  if (addedRefs.length === 1 && !removedRefs.length) return `Verweis gesetzt: → ${getName(addedRefs[0]!)}`;
  if (removedRefs.length === 1 && !addedRefs.length) return `Verweis entfernt: → ${getName(removedRefs[0]!)}`;
  return "Verweise geändert";
}

/** Context (issue #108): the labels name the item, so the change log documents the decision. */
function registerContextIpc(): void {
  handleSessionChange(
    IPC.setContext,
    (store, key: string, isContext: boolean) =>
      `${isContext ? "Als Kontext geführt" : "Zurück in die Chronologie"}: ${getContextLocation(store, key)}`,
    (store, key: string, isContext: boolean) => setContext(store, key, isContext),
  );
  handleSessionChange(
    IPC.setContextDetails,
    (store, key: string, _details: ContextDetails) => `Kontext geändert: ${getContextName(store, key)}`,
    (store, key: string, details: ContextDetails) => setContextDetails(store, key, details),
  );
  handleSessionChange(
    IPC.moveContext,
    (store, key: string, position: number) =>
      `Kontext umsortiert: ${getContextName(store, key)} von Stelle ${getContextPosition(store, key)} auf ${position}`,
    (store, key: string, position: number) => moveContext(store, key, position),
  );
  handleSessionChange(IPC.sortContextByPage, "Kontext nach Seite geordnet", (store, sessionId: string) =>
    sortContextByPage(store, sessionId),
  );
  handleSessionChange(
    IPC.setEntryRefs,
    getDiaryEntryContextRefsStepLabel,
    (store, entryId: string, contextRefs: string[]) => setEntryRefs(store, entryId, contextRefs),
  );
  handleUndoableChange(
    IPC.createContextText,
    "Kontext als Text angelegt",
    (_event, sessionId: string, contextText: { title: string; text: string }) => {
      const store = requireStore();
      const entryId = createContextText(store, sessionId, contextText);
      return { sessionView: getSessionView(store, sessionId), key: contextKey.entry(entryId) };
    },
  );
}
