/**
 * IPC calls for reviewing and transcribing: episodes, transcript, notes, diary and context.
 *
 * Counterparts in the UI (`apps/desktop/src/renderer/`): episodes and waveforms in the room “Zeitachse”
 * (`rooms/timeline/EpisodeTrack.tsx`, `WaveformStrip.tsx`); transcript, work notes, diary and context in the room
 * “Transkription” (`rooms/transcription/`). The rules live in `../episodes.ts`,
 * `../transcript.ts`, `../notes.ts`, `../diary.ts` and `../context.ts`.
 */
import { dialog } from "electron";
import { contextKey, type ProjectStore } from "@feldspur/core";
import { FINE_MAX_PEAK_SAMPLE_RATE, readPeaks, TRANSCRIPT_EXTENSIONS } from "@feldspur/media";
import {
  IPC,
  type ContextDetails,
  type DiaryEntryKind,
  type DiaryPatch,
  type EpisodeEdge,
  type FeldspurApi,
  type DiaryEntryFrame,
  type ScanPageLabelInput,
  type TranscriptImportInput,
  type TranscriptImportMode,
  type TranscriptLineSplit,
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
  setDiaryEntryRefs,
  sortContextByPage,
} from "../context.ts";
import { getNativeText } from "../native-texts.ts";
import { handle } from "./handle.ts";
import {
  addDiaryEntryFrame,
  confirmDiaryEntryEnd,
  createDiaryEntry,
  createDiaryEntryWithoutScan,
  deleteDiaryEntry,
  moveDiaryEntryFrame,
  patchDiaryEntry,
  removeDiaryEntryFrame,
  setDiaryEntryKind,
  setDiaryEntryFrameDiaryPageNumber,
  setDiaryEntryTypedUp,
} from "../diary.ts";
import {
  continueScanPageNumbering,
  setScanPageHasNoDiaryEntry,
  setScanPageNumbering,
  setScanPageRotation,
} from "../scan-pages.ts";
import { addNote, deleteNote, updateNote } from "../notes.ts";
import {
  addLine,
  deleteLine,
  importLines,
  markLinesRead,
  previewLines,
  readTranscriptFile,
  splitLine,
  updateLine,
} from "../transcript.ts";
import { addEpisodeAround, moveEpisodeEdge, getTimelineEnvelopes } from "../episodes.ts";
import { getSessionView } from "../view.ts";
import { getParentWindow, requireStore, requireStillOpen } from "../state.ts";
import { NOTIFYING_STEP } from "../../shared/steps.ts";
import { handleUndoableChange, handleSessionChange } from "./undoable.ts";
import { defineErrors, type ErrorsOf, state } from "@feldspur/core/errors";

const E = defineErrors("main/ipc/review", {
  noSoundTrack: state<{ label: string }>(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type ReviewIpcErrors = ErrorsOf<typeof E>;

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

/** Asks for a transcript file with the system's dialog; null if it was cancelled. */
async function chooseTranscriptPath(): Promise<string | null> {
  const dialogResult = await dialog.showOpenDialog(getParentWindow(), {
    title: getNativeText("importTranscript"),
    properties: ["openFile"],
    filters: [{ name: getNativeText("transcriptFiles"), extensions: TRANSCRIPT_EXTENSIONS }],
  });
  return dialogResult.canceled ? null : (dialogResult.filePaths[0] ?? null);
}

/** What a transcript file holds for a recording; without a path, the file is asked first. Imports nothing. */
async function previewTranscriptImport(
  sourceId: string,
  path?: string,
): ReturnType<FeldspurApi["previewTranscriptImport"]> {
  const store = requireStore();
  const chosenPath = path ?? (await chooseTranscriptPath());
  if (chosenPath === null) return null;
  const transcriptFile = await readTranscriptFile(chosenPath);
  requireStillOpen(store);
  return previewLines(store, sourceId, transcriptFile);
}

/**
 * Imports a transcript file into a recording. The file is read again, so what is imported is what it holds now; only
 * the writing part is an undo step.
 */
async function importTranscript(
  sourceId: string,
  input: TranscriptImportInput,
): ReturnType<FeldspurApi["importTranscript"]> {
  const store = requireStore();
  const { lines } = await readTranscriptFile(input.path);
  requireStillOpen(store);
  const imported = store.history.record(TRANSCRIPT_IMPORT_STEP_LABEL[input.mode], () =>
    importLines(store, sourceId, lines, input),
  );
  return { sessionView: getSessionView(store, imported.sessionId), count: imported.count, dropped: imported.dropped };
}

/** The labels of the steps that import a transcript, by how it joins the existing lines. */
const TRANSCRIPT_IMPORT_STEP_LABEL = {
  append: "Transkript importiert",
  replace: "Zeilen ersetzt",
} as const satisfies Record<TranscriptImportMode, string>;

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
  handleUndoableChange(
    IPC.splitTranscriptLine,
    "Zeile geteilt",
    (_event, lineId: string, split: TranscriptLineSplit) => {
      const store = requireStore();
      const { sessionId, secondLineId } = splitLine(store, lineId, split);
      return { sessionView: getSessionView(store, sessionId), secondLineId };
    },
  );
  // Work state, no undo step: earlier steps stay undoable and leave the marks alone (`History.saveWorkState`).
  handle(IPC.markTranscriptLinesRead, (_event, lineIds: string[]) => {
    const store = requireStore();
    return getSessionView(
      store,
      store.history.saveWorkState("Zeilen als gelesen markiert", () => markLinesRead(store, lineIds)),
    );
  });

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

  handle(IPC.previewTranscriptImport, (_event, sourceId: string, path?: string) =>
    previewTranscriptImport(sourceId, path),
  );
  handle(IPC.importTranscript, (_event, sourceId: string, input: TranscriptImportInput) =>
    importTranscript(sourceId, input),
  );
}

/** Diary: entries with frames or without a scan, their kind and end, scan pages and their numbering. */
function registerDiaryIpc(): void {
  handleUndoableChange(
    IPC.createDiaryEntry,
    "Tagebucheintrag angelegt",
    (_event, sourceId: string, frame: DiaryEntryFrame) => {
      const store = requireStore();
      const createdDiaryEntry = createDiaryEntry(store, sourceId, frame);
      return {
        sessionView: getSessionView(store, createdDiaryEntry.sessionId),
        diaryEntryId: createdDiaryEntry.diaryEntry.id,
      };
    },
  );
  handleUndoableChange(IPC.createDiaryEntryWithoutScan, "Eintrag ohne Scan angelegt", (_event, sessionId: string) => {
    const store = requireStore();
    const createdDiaryEntry = createDiaryEntryWithoutScan(store, sessionId);
    return { sessionView: getSessionView(store, sessionId), diaryEntryId: createdDiaryEntry.id };
  });
  handleSessionChange(
    IPC.addDiaryEntryFrame,
    "Rahmen ergänzt",
    (store, diaryEntryId: string, sourceId: string, frame: DiaryEntryFrame) =>
      addDiaryEntryFrame(store, diaryEntryId, sourceId, frame),
  );
  handleSessionChange(IPC.removeDiaryEntryFrame, "Rahmen entfernt", (store, diaryEntryId: string, index: number) =>
    removeDiaryEntryFrame(store, diaryEntryId, index),
  );
  handleSessionChange(
    IPC.moveDiaryEntryFrame,
    "Rahmen verschoben",
    (store, diaryEntryId: string, index: number, frame: DiaryEntryFrame) =>
      moveDiaryEntryFrame(store, diaryEntryId, index, frame),
  );
  handleSessionChange(
    IPC.setDiaryEntryFrameDiaryPageNumber,
    "Seitenzahl geändert",
    (store, diaryEntryId: string, index: number, diaryPageNumber: number | null) =>
      setDiaryEntryFrameDiaryPageNumber(store, diaryEntryId, index, diaryPageNumber),
  );
  handleSessionChange(IPC.deleteDiaryEntry, NOTIFYING_STEP.diaryEntryDeleted, (store, diaryEntryId: string) =>
    deleteDiaryEntry(store, diaryEntryId),
  );
  handleSessionChange(
    IPC.patchDiaryEntry,
    "Tagebucheintrag geändert",
    (store, diaryEntryId: string, patch: DiaryPatch) => patchDiaryEntry(store, diaryEntryId, patch),
  );
  handleSessionChange(
    IPC.setDiaryEntryTypedUp,
    (_store, _diaryEntryId: string, isTypedUp: boolean) =>
      isTypedUp ? "Eintrag abgetippt" : "Eintrag wieder zum Abtippen",
    (store, diaryEntryId: string, isTypedUp: boolean) => setDiaryEntryTypedUp(store, diaryEntryId, isTypedUp),
  );
  handleSessionChange(
    IPC.setDiaryEntryKind,
    (_store, _diaryEntryId: string, kind: DiaryEntryKind) => DIARY_ENTRY_KIND_STEP_LABEL[kind],
    (store, diaryEntryId: string, kind: DiaryEntryKind, marginNoteOfDiaryEntryId?: string) =>
      setDiaryEntryKind(store, diaryEntryId, kind, marginNoteOfDiaryEntryId),
  );
  handleSessionChange(
    IPC.confirmDiaryEntryEnd,
    (_store, _diaryEntryId: string, isEndConfirmed: boolean) =>
      isEndConfirmed ? "Eintrag endet hier" : "Fortsetzung wieder gefragt",
    (store, diaryEntryId: string, isEndConfirmed: boolean) => confirmDiaryEntryEnd(store, diaryEntryId, isEndConfirmed),
  );
  registerScanPageIpc();
}

/** The labels of the steps that change an entry's kind, by the kind it gets. */
const DIARY_ENTRY_KIND_STEP_LABEL = {
  timed: "Als Eintrag mit Uhrzeit geführt",
  context: "Als Kontext geführt",
  marginNote: "Als Randnotiz geführt",
} as const satisfies Record<DiaryEntryKind, string>;

/** Scan pages: numbering, no entry, turning. */
function registerScanPageIpc(): void {
  handleSessionChange(
    IPC.setScanPageNumbering,
    "Seitenzählung geändert",
    (store, sourceId: string, scanPageLabelInputs: ScanPageLabelInput[]) =>
      setScanPageNumbering(store, sourceId, scanPageLabelInputs),
  );
  handleSessionChange(
    IPC.continueScanPageNumbering,
    "In den folgenden Scans weitergezählt",
    (store, sourceId: string) => continueScanPageNumbering(store, sourceId),
  );
  handleSessionChange(
    IPC.setScanPageHasNoDiaryEntry,
    (_store, _sourceId: string, _scanPageIndex: number, hasNoDiaryEntry: boolean) =>
      hasNoDiaryEntry ? "Scanseite ohne Eintrag" : "Scanseite wieder offen",
    (store, sourceId: string, scanPageIndex: number, hasNoDiaryEntry: boolean) =>
      setScanPageHasNoDiaryEntry(store, sourceId, scanPageIndex, hasNoDiaryEntry),
  );
  handleSessionChange(
    IPC.setScanPageRotation,
    "Scanseite gedreht",
    (store, sourceId: string, scanPageIndex: number, rotationDegrees: number) =>
      setScanPageRotation(store, sourceId, scanPageIndex, rotationDegrees),
  );
}

/**
 * The label of the step that changes an entry's references to context items: the one item set or removed, or just
 * that the references changed.
 */
function getDiaryEntryContextRefsStepLabel(
  store: ProjectStore,
  diaryEntryId: string,
  contextRefs: readonly string[],
): string {
  const refsBefore = store.getDiaryEntry(diaryEntryId).contextRefs;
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
    IPC.setDiaryEntryRefs,
    getDiaryEntryContextRefsStepLabel,
    (store, diaryEntryId: string, contextRefs: string[]) => setDiaryEntryRefs(store, diaryEntryId, contextRefs),
  );
  handleUndoableChange(
    IPC.createContextText,
    "Kontext als Text angelegt",
    (_event, sessionId: string, contextText: { title: string; text: string }) => {
      const store = requireStore();
      const diaryEntryId = createContextText(store, sessionId, contextText);
      return { sessionView: getSessionView(store, sessionId), key: contextKey.diaryEntry(diaryEntryId) };
    },
  );
}
