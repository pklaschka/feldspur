import { useEffect, useState } from "react";
import type { SessionView, SourceView, RecordingTranscriptImportMode } from "../../../../shared/api.ts";
import { focusByAttribute, TRANSCRIPT_LINE_TEXT_ATTRIBUTE } from "../textFields/focusTargets.ts";
import { getTranscriptLinesOfRecording } from "../recordingTranscript/transcriptLines.ts";
import { useRecordingTranscriptFile, type RecordingTranscriptFileOutcome } from "./useRecordingTranscriptFile.ts";
import { useRecordingTranscriptImportMutation } from "./useRecordingTranscriptImportMutation.ts";

/** State and handlers of the import dialog, as its form and its footer take them. */
export type ImportDialogState = ReturnType<typeof useImportDialog>;

/**
 * State and handlers of the import dialog: the chosen file, what was chosen and typed, the question before replacing,
 * and the import itself.
 *
 * @param onClose Takes the dialog away: after an import, on “Abbrechen”, and when the system's file dialog was
 *   cancelled before any file was chosen.
 * @returns `preview` is `null` while there is nothing to import; `isOpen` is false until the first file was chosen.
 */
export function useImportDialog(sessionView: SessionView, source: SourceView, onClose: () => void) {
  const { isClosing, closeDialog, closeAfterImport } = useCloseAfterFocusReturn(onClose);
  const { fileOutcome, chooseFile, isChoosing } = useRecordingTranscriptFile(source.id, onClose);
  const importMutation = useRecordingTranscriptImportMutation(sessionView, source.id, closeAfterImport);
  const [importMode, setMode] = useState<RecordingTranscriptImportMode>("append");
  const [speaker, setSpeaker] = useState("");
  const [isAskingBeforeReplacing, setIsAskingBeforeReplacing] = useState(false);
  const preview = getImportablePreview(fileOutcome);
  const existingTranscriptLineCount = getTranscriptLinesOfRecording(sessionView.transcriptLines, source.id).length;
  const isBusy = isChoosing || importMutation.isPending;
  const importFile = () => {
    setIsAskingBeforeReplacing(false);
    if (preview && !isBusy) importMutation.mutate({ importMode, path: preview.path, speaker: speaker.trim() });
  };
  return {
    isOpen: fileOutcome !== null && !isClosing,
    closeDialog,
    fileOutcome,
    preview,
    chooseFile,
    /** A file is being chosen or the import runs: nothing can be changed. */
    isBusy,
    isImporting: importMutation.isPending,
    importError: importMutation.error,
    existingTranscriptLineCount,
    mode: importMode,
    setMode,
    speaker,
    setSpeaker,
    /** The main button: asks back before lines go, otherwise imports at once. */
    submitForm: () => {
      if (importMode === "replace" && existingTranscriptLineCount > 0) setIsAskingBeforeReplacing(true);
      else importFile();
    },
    isAskingBeforeReplacing,
    cancelReplacing: () => setIsAskingBeforeReplacing(false),
    importFile,
  };
}

/**
 * Closes the dialog in two steps: first its element is closed (`open` false), so the browser gives the focus back to
 * where it was, and only then the room takes the dialog away. After an import the focus goes on to the first imported
 * line: while the dialog is open, the browser lets nothing behind it take the focus.
 *
 * @param onClosed Takes the dialog away.
 */
function useCloseAfterFocusReturn(onClosed: () => void) {
  const [closing, setClosing] = useState<{ firstImportedTranscriptLineId: string | null } | null>(null);
  // Syncs the room's store and the keyboard focus with the dialog element, which the effect of `Dialog` has closed
  // just before this one.
  useEffect(() => {
    if (!closing) return;
    onClosed();
    if (closing.firstImportedTranscriptLineId !== null)
      focusByAttribute(TRANSCRIPT_LINE_TEXT_ATTRIBUTE, closing.firstImportedTranscriptLineId);
  }, [closing, onClosed]);
  return {
    isClosing: closing !== null,
    closeDialog: () => setClosing({ firstImportedTranscriptLineId: null }),
    closeAfterImport: (firstImportedTranscriptLineId: string | null) => setClosing({ firstImportedTranscriptLineId }),
  };
}

/** What the chosen file holds, if it holds a line for the recording; `null` while there is nothing to import. */
function getImportablePreview(fileOutcome: RecordingTranscriptFileOutcome | null) {
  return fileOutcome?.kind === "readable" && fileOutcome.preview.transcriptLineCount > 0 ? fileOutcome.preview : null;
}
