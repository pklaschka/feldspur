/**
 * IPC calls for reviewing and transcribing: episodes, notes, diary and context, with the transcript lines from
 * `recording-transcript.ts` next to it.
 *
 * Counterparts in the UI (`apps/desktop/src/renderer/`): episodes and waveforms in the room “Zeitachse”
 * (`rooms/timeline/EpisodeTrack.tsx`, `WaveformPicture.tsx`); work notes, diary and context in the room
 * “Transkription” (`rooms/transcription/`). The rules live in `../session/episodes.ts`,
 * `../session/notes.ts`, `../diary/diary.ts` and `../session/context.ts`.
 */
import { contextKey, getDiaryEntryKind, type ProjectStore } from "@feldspur/core";
import { computeEnvelope, getDrawnPeakSampleRate, packEnvelope, readPeaks } from "@feldspur/media";
import {
  IPC,
  type ContextDetails,
  type DiaryEntryKind,
  type DiaryEntryPatch,
  type EpisodeEdge,
  type DiaryEntryFrame,
  type ScanPageLabelInput,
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
} from "../session/context.ts";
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
} from "../diary/diary.ts";
import {
  continueScanPageNumbering,
  setScanPageHasNoDiaryEntry,
  setScanPageNumbering,
  setScanPageRotation,
} from "../diary/scan-pages.ts";
import { addNote, deleteNote, updateNote } from "../session/notes.ts";
import { addEpisodeAround, getTimelineEnvelope, getTimelineEnvelopes, moveEpisodeEdge } from "../session/episodes.ts";
import { setDiaryEntryTranscribed } from "../diary/diary-transcribed.ts";
import { getSessionView } from "../view/view.ts";
import { requireStore } from "../state.ts";
import { NOTIFYING_STEP } from "../../shared/steps.ts";
import { registerRecordingTranscriptIpc } from "./recording-transcript.ts";
import { handleUndoableChange, handleSessionChange } from "./undoable.ts";
import { defineErrors, type ErrorsOf, defineStateError } from "@feldspur/core/errors";

const E = defineErrors("main/ipc/review", {
  noSoundTrack: defineStateError<{ label: string }>(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type ReviewIpcErrors = ErrorsOf<typeof E>;

/** The labels of the steps that change an entry's kind, by the kind it gets. */
const DIARY_ENTRY_KIND_STEP_LABEL = {
  timed: "Als Eintrag mit Uhrzeit geführt",
  context: "Als Kontext geführt",
  marginNote: "Als Randnotiz geführt",
} as const satisfies Record<DiaryEntryKind, string>;

/** Registers the calls for reviewing and transcribing, one group after the other. */
export function registerReviewIpc(): void {
  registerEpisodeIpc();
  registerRecordingTranscriptIpc();
  registerNoteAndWaveformIpc();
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
  handle(IPC.readEnvelope, async (_event, sourceId: string) => {
    const envelope = await computeEnvelope(requireStore().getSource(sourceId).originalPath);
    return getTimelineEnvelope(packEnvelope(envelope), envelope.rate);
  });
}

/** Work notes on the files, and the waveform to transcribe along. */
function registerNoteAndWaveformIpc(): void {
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
    if (source.sourceKind !== "audio" && source.sourceKind !== "video") throw E.noSoundTrack({ label: source.label });
    // The UI draws these peaks: decoded so finely that a short click keeps its height, not at the rate that is enough
    // for comparing two recordings.
    return readPeaks(source.originalPath, fromMediaMs, toMediaMs, buckets, {
      sampleRate: getDrawnPeakSampleRate(toMediaMs - fromMediaMs, buckets),
    });
  });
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
  handleSessionChange(
    IPC.deleteDiaryEntry,
    (store, diaryEntryId: string) =>
      getDiaryEntryKind(store.getDiaryEntry(diaryEntryId)) === "context"
        ? NOTIFYING_STEP.contextDeleted
        : NOTIFYING_STEP.diaryEntryDeleted,
    (store, diaryEntryId: string) => deleteDiaryEntry(store, diaryEntryId),
  );
  handleSessionChange(
    IPC.patchDiaryEntry,
    "Tagebucheintrag geändert",
    (store, diaryEntryId: string, patch: DiaryEntryPatch) => patchDiaryEntry(store, diaryEntryId, patch),
  );
  handleSessionChange(
    IPC.setDiaryEntryTranscribed,
    (_store, _diaryEntryId: string, isTranscribed: boolean) =>
      isTranscribed ? "Eintrag abgetippt" : "Eintrag wieder zum Abtippen",
    (store, diaryEntryId: string, isTranscribed: boolean) =>
      setDiaryEntryTranscribed(store, diaryEntryId, isTranscribed),
  );
  handleSessionChange(
    IPC.setDiaryEntryKind,
    (_store, _diaryEntryId: string, diaryEntryKind: DiaryEntryKind) => DIARY_ENTRY_KIND_STEP_LABEL[diaryEntryKind],
    (store, diaryEntryId: string, diaryEntryKind: DiaryEntryKind, marginNoteOfDiaryEntryId?: string) =>
      setDiaryEntryKind(store, diaryEntryId, diaryEntryKind, marginNoteOfDiaryEntryId),
  );
  handleSessionChange(
    IPC.confirmDiaryEntryEnd,
    (_store, _diaryEntryId: string, isEndConfirmed: boolean) =>
      isEndConfirmed ? "Eintrag endet hier" : "Fortsetzung wieder gefragt",
    (store, diaryEntryId: string, isEndConfirmed: boolean) => confirmDiaryEntryEnd(store, diaryEntryId, isEndConfirmed),
  );
  registerScanPageIpc();
}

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
    (store, key: string, contextPosition: number) =>
      `Kontext umsortiert: ${getContextName(store, key)} von Stelle ${getContextPosition(store, key)} auf ${contextPosition}`,
    (store, key: string, contextPosition: number) => moveContext(store, key, contextPosition),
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
