import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "../../../ui/index.ts";
import { formatSubmitLabel } from "./importTexts.ts";
import { RecordingTranscriptFormatsHelp } from "./RecordingTranscriptFormatsHelp.tsx";
import type { ImportDialogState } from "./useImportDialog.ts";

/** Properties of `ImportDialogActions`. */
export interface ImportDialogActionsProps {
  /** Id of the form the main button sends. */
  formId: string;
  /** State and handlers of the dialog whose foot this is. */
  importDialog: ImportDialogState;
}

/**
 * The foot of the import dialog: “Welche Formate gehen?”, “Abbrechen” and the main button, which says how many lines
 * it puts in (“212 Zeilen einordnen”). While the chosen file has nothing to import, “Andere Datei…” is the main button.
 */
export function ImportDialogActions({ formId, importDialog }: ImportDialogActionsProps) {
  const { i18n } = useLingui();
  const { preview, isBusy } = importDialog;
  return (
    <>
      <RecordingTranscriptFormatsHelp />
      <Button disabled={isBusy} onClick={importDialog.closeDialog}>
        <Trans comment="Button that leaves a dialog without doing anything">Abbrechen</Trans>
      </Button>
      {preview ? (
        <Button variant="primary" type="submit" form={formId} disabled={isBusy}>
          {formatSubmitLabel(
            importDialog.mode,
            preview.transcriptLineCount,
            importDialog.existingTranscriptLineCount,
            i18n,
          )}
        </Button>
      ) : (
        <Button variant="primary" disabled={isBusy} onClick={importDialog.chooseFile}>
          <Trans comment="Button in the import dialog: asks for another transcript file">Andere Datei…</Trans>
        </Button>
      )}
    </>
  );
}
