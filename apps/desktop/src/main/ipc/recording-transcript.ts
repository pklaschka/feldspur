/**
 * IPC calls for the transcript lines of a recording: create, change, split, delete, mark as read, and import a finished
 * transcript with its preview. Registered with the other calls for transcribing (`review.ts`). The rules live in
 * `../session/recording-transcript.ts`; the counterpart in the UI is the room “Transkription” (`rooms/transcription/`).
 */
import { dialog } from "electron";
import { RECORDING_TRANSCRIPT_EXTENSIONS } from "@feldspur/media";
import {
  IPC,
  type FeldspurApi,
  type RecordingTranscriptImportInput,
  type RecordingTranscriptImportMode,
  type TranscriptLineSplit,
  type TranscriptLinePatch,
} from "../../shared/api.ts";
import { NOTIFYING_STEP, ROOM_ANNOUNCED_STEP } from "../../shared/steps.ts";
import { getNativeText } from "../window/native-texts.ts";
import { getParentWindow, requireStore, requireStillOpen } from "../state.ts";
import {
  addTranscriptLine,
  deleteTranscriptLine,
  importTranscriptLines,
  markTranscriptLinesRead,
  previewTranscriptLines,
  readRecordingTranscriptFile,
  splitTranscriptLine,
  updateTranscriptLine,
} from "../session/recording-transcript.ts";
import { getSessionView } from "../view/view.ts";
import { handle } from "./handle.ts";
import { handleUndoableChange, handleSessionChange } from "./undoable.ts";

/** The labels of the steps that import a transcript, by how it joins the existing lines. */
const RECORDING_TRANSCRIPT_IMPORT_STEP_LABEL = {
  append: ROOM_ANNOUNCED_STEP.recordingTranscriptImported,
  replace: ROOM_ANNOUNCED_STEP.recordingTranscriptReplaced,
} as const satisfies Record<RecordingTranscriptImportMode, string>;

/** Registers the calls for transcript lines. */
export function registerRecordingTranscriptIpc(): void {
  handleUndoableChange(
    IPC.addTranscriptLine,
    "Zeile angelegt",
    (_event, sourceId: string, transcriptLine: { atMediaMs: number; speaker: string; text: string }) => {
      const store = requireStore();
      const addedTranscriptLine = addTranscriptLine(store, sourceId, transcriptLine);
      return {
        sessionView: getSessionView(store, store.getSource(sourceId).sessionId),
        transcriptLineId: addedTranscriptLine.id,
      };
    },
  );
  handleSessionChange(
    IPC.updateTranscriptLine,
    "Zeile geändert",
    (store, transcriptLineId: string, patch: TranscriptLinePatch) =>
      updateTranscriptLine(store, transcriptLineId, patch),
  );
  handleSessionChange(
    IPC.deleteTranscriptLine,
    NOTIFYING_STEP.transcriptLineDeleted,
    (store, transcriptLineId: string) => deleteTranscriptLine(store, transcriptLineId),
  );
  handleUndoableChange(
    IPC.splitTranscriptLine,
    "Zeile geteilt",
    (_event, transcriptLineId: string, split: TranscriptLineSplit) => {
      const store = requireStore();
      const { sessionId, secondTranscriptLineId } = splitTranscriptLine(store, transcriptLineId, split);
      return { sessionView: getSessionView(store, sessionId), secondTranscriptLineId };
    },
  );
  // Work state, no undo step: earlier steps stay undoable and leave the marks alone (`History.saveWorkState`).
  handle(IPC.markTranscriptLinesRead, (_event, transcriptLineIds: string[]) => {
    const store = requireStore();
    return getSessionView(
      store,
      store.history.saveWorkState("Zeilen als gelesen markiert", () =>
        markTranscriptLinesRead(store, transcriptLineIds),
      ),
    );
  });

  handle(IPC.previewRecordingTranscriptImport, (_event, sourceId: string, path?: string) =>
    previewRecordingTranscriptImport(sourceId, path),
  );
  handle(IPC.importRecordingTranscript, (_event, sourceId: string, input: RecordingTranscriptImportInput) =>
    importRecordingTranscript(sourceId, input),
  );
}

/** What a transcript file holds for a recording; without a path, the file is asked first. Imports nothing. */
async function previewRecordingTranscriptImport(
  sourceId: string,
  path?: string,
): ReturnType<FeldspurApi["previewRecordingTranscriptImport"]> {
  const store = requireStore();
  const chosenPath = path ?? (await chooseRecordingTranscriptPath());
  if (chosenPath === null) return null;
  const recordingTranscriptFile = await readRecordingTranscriptFile(chosenPath);
  requireStillOpen(store);
  return previewTranscriptLines(store, sourceId, recordingTranscriptFile);
}

/** Asks for a transcript file with the system's dialog; null if it was cancelled. */
async function chooseRecordingTranscriptPath(): Promise<string | null> {
  const dialogResult = await dialog.showOpenDialog(getParentWindow(), {
    title: getNativeText("importRecordingTranscript"),
    properties: ["openFile"],
    filters: [{ name: getNativeText("recordingTranscriptFiles"), extensions: RECORDING_TRANSCRIPT_EXTENSIONS }],
  });
  return dialogResult.canceled ? null : (dialogResult.filePaths[0] ?? null);
}

/**
 * Imports a transcript file into a recording. The file is read again, so what is imported is what it holds now; only
 * the writing part is an undo step.
 */
async function importRecordingTranscript(
  sourceId: string,
  input: RecordingTranscriptImportInput,
): ReturnType<FeldspurApi["importRecordingTranscript"]> {
  const store = requireStore();
  const { transcriptLines } = await readRecordingTranscriptFile(input.path);
  requireStillOpen(store);
  const { sessionId, ...importedCounts } = store.history.record(
    RECORDING_TRANSCRIPT_IMPORT_STEP_LABEL[input.importMode],
    () => importTranscriptLines(store, sourceId, transcriptLines, input),
  );
  return { sessionView: getSessionView(store, sessionId), ...importedCounts };
}
