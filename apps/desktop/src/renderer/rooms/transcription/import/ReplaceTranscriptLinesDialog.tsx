import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Dialog } from "../../../ui/index.ts";

/** Properties of `ReplaceTranscriptLinesDialog`. */
export interface ReplaceTranscriptLinesDialogProps {
  open: boolean;
  /** Short label of the recording (“V-02”). */
  recordingLabel: string;
  /** How many lines the recording has now; they go. */
  existingTranscriptLineCount: number;
  /** How many lines take their place. */
  importedTranscriptLineCount: number;
  /** Name of the file they come from. */
  fileName: string;
  /** The question was left without replacing. */
  onCancel: () => void;
  /** “Ersetzen” was pressed; the caller closes the question and acts. */
  onConfirm: () => void;
}

/**
 * The question before an import takes the place of the lines a recording has: “38 Zeilen von V-02 ersetzen?”. Lies
 * above the import dialog, which stays open behind it; the focus starts on “Abbrechen”, the safe answer.
 */
export function ReplaceTranscriptLinesDialog(props: ReplaceTranscriptLinesDialogProps) {
  const { t } = useLingui();
  const { recordingLabel, existingTranscriptLineCount, importedTranscriptLineCount, fileName } = props;
  return (
    <Dialog
      open={props.open}
      onClose={props.onCancel}
      size="sm"
      title={t({
        comment:
          "Question before an import replaces the lines of a recording; {existingTranscriptLineCount}: lines it has now, {recordingLabel}: its short label like V-02",
        message: `${plural(existingTranscriptLineCount, { one: "Eine Zeile", other: "# Zeilen" })} von ${recordingLabel} ersetzen?`,
      })}
      description={t({
        comment:
          "Below the question before an import replaces the lines of a recording; {importedTranscriptLineCount}: lines that come, {fileName}: the file they come from",
        message: `An ihre Stelle ${plural(importedTranscriptLineCount, { one: "tritt eine Zeile", other: "treten die # Zeilen" })} aus ${fileName}. Das lässt sich rückgängig machen.`,
      })}
      actions={
        <>
          <Button data-autofocus onClick={props.onCancel}>
            <Trans comment="Button that leaves a dialog without doing anything">Abbrechen</Trans>
          </Button>
          <Button variant="primary" onClick={props.onConfirm}>
            <Trans comment="Button in the question before an import replaces the lines of a recording">Ersetzen</Trans>
          </Button>
        </>
      }
    />
  );
}
