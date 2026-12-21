/**
 * IPC calls for the transcript lines of a recording: create, change, split, delete, mark as read, and import a finished
 * transcript with its preview. Registered with the other calls for transcribing (`review.ts`). The rules live in
 * `../transcript.ts`; the counterpart in the UI is the room “Transkription” (`rooms/transcription/`).
 */
import { dialog } from "electron";
import { TRANSCRIPT_EXTENSIONS } from "@feldspur/media";
import {
  IPC,
  type FeldspurApi,
  type TranscriptImportInput,
  type TranscriptImportMode,
  type TranscriptLineSplit,
  type TranscriptPatch,
} from "../../shared/api.ts";
import { NOTIFYING_STEP, ROOM_ANNOUNCED_STEP } from "../../shared/steps.ts";
import { getNativeText } from "../native-texts.ts";
import { getParentWindow, requireStore, requireStillOpen } from "../state.ts";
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
import { getSessionView } from "../view.ts";
import { handle } from "./handle.ts";
import { handleUndoableChange, handleSessionChange } from "./undoable.ts";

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
  append: ROOM_ANNOUNCED_STEP.transcriptImported,
  replace: ROOM_ANNOUNCED_STEP.transcriptLinesReplaced,
} as const satisfies Record<TranscriptImportMode, string>;

/** Registers the calls for transcript lines. */
export function registerTranscriptIpc(): void {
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
  handleSessionChange(IPC.deleteTranscriptLine, NOTIFYING_STEP.transcriptLineDeleted, (store, lineId: string) =>
    deleteLine(store, lineId),
  );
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

  handle(IPC.previewTranscriptImport, (_event, sourceId: string, path?: string) =>
    previewTranscriptImport(sourceId, path),
  );
  handle(IPC.importTranscript, (_event, sourceId: string, input: TranscriptImportInput) =>
    importTranscript(sourceId, input),
  );
}
