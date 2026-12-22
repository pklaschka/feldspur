import { useEffect, useState } from "react";
import type { SessionView, SourceView, TranscriptImportMode } from "../../../../shared/api.ts";
import { useTranscriptFile, type TranscriptFileOutcome } from "./useTranscriptFile.ts";
import { useTranscriptImportMutation } from "./useTranscriptImportMutation.ts";

/** What the chosen file holds, if it holds a line for the recording; `null` while there is nothing to import. */
const getImportablePreview = (fileOutcome: TranscriptFileOutcome | null) =>
  fileOutcome?.kind === "readable" && fileOutcome.preview.lineCount > 0 ? fileOutcome.preview : null;

/**
 * Closes the dialog in two steps: first its element is closed (`open` false), so the browser gives the focus back to
 * where it was, and only then the room takes the dialog away.
 *
 * @param onClosed Takes the dialog away.
 */
function useCloseAfterFocusReturn(onClosed: () => void) {
  const [isClosing, setIsClosing] = useState(false);
  // Syncs the room's store with the dialog element, which the effect of `Dialog` has closed just before this one.
  useEffect(() => {
    if (isClosing) onClosed();
  }, [isClosing, onClosed]);
  return { isClosing, closeDialog: () => setIsClosing(true) };
}

/**
 * State and handlers of the import dialog: the chosen file, what was chosen and typed, the question before replacing,
 * and the import itself.
 *
 * @param onClose Takes the dialog away: after an import, on “Abbrechen”, and when the system's file dialog was
 *   cancelled before any file was chosen.
 * @returns `preview` is `null` while there is nothing to import; `isOpen` is false until the first file was chosen.
 */
export function useImportDialog(sessionView: SessionView, source: SourceView, onClose: () => void) {
  const { isClosing, closeDialog } = useCloseAfterFocusReturn(onClose);
  const { fileOutcome, chooseFile, isChoosing } = useTranscriptFile(source.id, onClose);
  const importMutation = useTranscriptImportMutation(sessionView, source.id, closeDialog);
  const [mode, setMode] = useState<TranscriptImportMode>("append");
  const [speaker, setSpeaker] = useState("");
  const [isAskingBeforeReplacing, setIsAskingBeforeReplacing] = useState(false);
  const preview = getImportablePreview(fileOutcome);
  const existingLineCount = sessionView.transcript.filter((line) => line.sourceId === source.id).length;
  const isBusy = isChoosing || importMutation.isPending;
  const importFile = () => {
    setIsAskingBeforeReplacing(false);
    if (preview && !isBusy) importMutation.mutate({ mode, path: preview.path, speaker: speaker.trim() });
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
    existingLineCount,
    mode,
    setMode,
    speaker,
    setSpeaker,
    /** The main button: asks back before lines go, otherwise imports at once. */
    submitForm: () => {
      if (mode === "replace" && existingLineCount > 0) setIsAskingBeforeReplacing(true);
      else importFile();
    },
    isAskingBeforeReplacing,
    cancelReplacing: () => setIsAskingBeforeReplacing(false),
    importFile,
  };
}
