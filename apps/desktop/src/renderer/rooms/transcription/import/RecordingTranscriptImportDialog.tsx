import { useLingui } from "@lingui/react/macro";
import { useId, useState, type ReactNode } from "react";
import type { SessionView, SourceView } from "../../../../shared/api.ts";
import { ErrorNote } from "../../../errors/index.ts";
import { Dialog, Progress } from "../../../ui/index.ts";
import { ImportDialogActions } from "./ImportDialogActions.tsx";
import { RecordingTranscriptFormatsAnswer, RecordingTranscriptFormatsLink } from "./RecordingTranscriptFormatsHelp.tsx";
import { ReplaceTranscriptLinesDialog } from "./ReplaceTranscriptLinesDialog.tsx";
import { RecordingTranscriptImportForm } from "./RecordingTranscriptImportForm.tsx";
import { UnusableFileMessage } from "./UnusableFileMessage.tsx";
import { useImportDialog } from "./useImportDialog.ts";

/** Properties of `RecordingTranscriptImportDialog`. */
export interface RecordingTranscriptImportDialogProps {
  sessionView: SessionView;
  /** The recording the lines are imported into. */
  source: SourceView;
  /** Closes the dialog (the room sends `closeRecordingTranscriptImport` to its store). */
  onClose: () => void;
}

/**
 * The dialog that takes a finished transcript file (SRT, VTT, JSON, TSV) over as lines of a recording. As it appears
 * it asks for the file with the system's dialog; once one is chosen it shows what the file holds and imports it as one
 * undo step, after asking back when the lines there are are to go. Its foot holds “Welche Formate gehen?” opposite
 * the buttons; the answer unfolds at the end of the content. Cancelling the system's dialog closes it unseen.
 * The room draws it while its store names a recording (`recordingTranscriptImportSourceId`); whoever offers “Transkript
 * importieren…” sends `openRecordingTranscriptImport`.
 */
export function RecordingTranscriptImportDialog({
  sessionView,
  source,
  onClose,
}: RecordingTranscriptImportDialogProps): ReactNode {
  const { t } = useLingui();
  const formId = useId();
  const formatsAnswerId = useId();
  const [isFormatsAnswerUnfolded, setIsFormatsAnswerUnfolded] = useState(false);
  const importDialog = useImportDialog(sessionView, source, onClose);
  const { preview, fileOutcome, existingTranscriptLineCount } = importDialog;
  const importedTranscriptLineCount = preview?.transcriptLineCount ?? 0;
  return (
    <>
      <Dialog
        open={importDialog.isOpen}
        onClose={importDialog.closeDialog}
        size="wide"
        dismiss={importDialog.isImporting ? "none" : "esc"}
        // With every control disabled, the scrolling part takes the focus itself.
        isTextOnly={importDialog.isImporting}
        title={t({
          comment: "Heading of the dialog that imports a transcript file",
          message: "Transkript importieren",
        })}
        actions={<ImportDialogActions formId={formId} importDialog={importDialog} />}
        footerStart={
          <RecordingTranscriptFormatsLink
            answerId={formatsAnswerId}
            isAnswerUnfolded={isFormatsAnswerUnfolded}
            onToggleAnswer={() => setIsFormatsAnswerUnfolded(!isFormatsAnswerUnfolded)}
          />
        }
      >
        {preview && (
          <RecordingTranscriptImportForm id={formId} source={source} preview={preview} importDialog={importDialog} />
        )}
        {!preview && fileOutcome && <UnusableFileMessage fileOutcome={fileOutcome} source={source} />}
        {importDialog.isImporting && (
          <Progress
            label={t({ comment: "Name of the bar while a transcript file is being imported", message: "Import" })}
          />
        )}
        {importDialog.importError && <ErrorNote error={importDialog.importError} />}
        <RecordingTranscriptFormatsAnswer id={formatsAnswerId} isUnfolded={isFormatsAnswerUnfolded} />
      </Dialog>
      <ReplaceTranscriptLinesDialog
        open={importDialog.isAskingBeforeReplacing}
        recordingLabel={source.label}
        existingTranscriptLineCount={existingTranscriptLineCount}
        importedTranscriptLineCount={importedTranscriptLineCount}
        fileName={preview?.fileName ?? ""}
        onCancel={importDialog.cancelReplacing}
        onConfirm={importDialog.importFile}
      />
    </>
  );
}
