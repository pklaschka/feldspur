import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Dialog } from "../../../ui/index.ts";

/** Properties of `ReplaceLinesDialog`. */
export interface ReplaceLinesDialogProps {
  open: boolean;
  /** Short label of the recording (“V-02”). */
  recordingLabel: string;
  /** How many lines the recording has now; they go. */
  existingLineCount: number;
  /** How many lines take their place. */
  importedLineCount: number;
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
export function ReplaceLinesDialog(props: ReplaceLinesDialogProps) {
  const { t } = useLingui();
  const { recordingLabel, existingLineCount, importedLineCount, fileName } = props;
  return (
    <Dialog
      open={props.open}
      onClose={props.onCancel}
      size="sm"
      title={t({
        comment:
          "Question before an import replaces the lines of a recording; {existingLineCount}: lines it has now, {recordingLabel}: its short label like V-02",
        message: `${plural(existingLineCount, { one: "# Zeile", other: "# Zeilen" })} von ${recordingLabel} ersetzen?`,
      })}
      description={t({
        comment:
          "Below the question before an import replaces the lines of a recording; {importedLineCount}: lines that come, {fileName}: the file they come from",
        message: `An ihre Stelle ${plural(importedLineCount, { one: "tritt die # Zeile", other: "treten die # Zeilen" })} aus ${fileName}. Das lässt sich rückgängig machen.`,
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
