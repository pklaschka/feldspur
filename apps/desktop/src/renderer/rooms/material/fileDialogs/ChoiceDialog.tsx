/**
 * A dialog of the room “Material” that asks for one of a few files or devices and then acts: the shape that joining
 * an image to a page, continuing a recording and merging devices share.
 */
import { Trans } from "@lingui/react/macro";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { ErrorNote } from "../../../errors/index.ts";
import { Button, Dialog, RadioGroup } from "../../../ui/index.ts";
import styles from "./ChoiceDialog.module.css";

/** Properties of `ChoiceDialog`. */
export interface ChoiceDialogProps {
  open: boolean;
  onClose: () => void;
  /** Heading of the dialog. */
  title: string;
  /** One or two sentences on what choosing does. */
  description: ReactNode;
  /** Name of the group of choices (“Zielgerät”). */
  legend: string;
  /** What can be chosen: `value` is handed to `onChoose`. */
  choices: readonly { value: string; label: ReactNode; description?: ReactNode }[];
  /** Text of the button that acts (“Zusammenlegen”). */
  confirmLabel: ReactNode;
  /** Said when the dialog is sent without a choice. */
  missingChoiceText: ReactNode;
  /** Called with the chosen value; the caller acts and closes the dialog when it worked. */
  onChoose: (value: string) => void;
  /** An error from acting; shown inside the dialog, which stays open. */
  error?: Error | null;
}

/**
 * A dialog with one question: a list of choices (radio buttons), “Abbrechen” and a button that acts on the choice.
 * Nothing is chosen at first, and sending it that way asks for a choice instead of acting. The caller holds `open`
 * and closes the dialog once `onChoose` succeeded; the choice starts fresh every time the dialog opens.
 */
export function ChoiceDialog(props: ChoiceDialogProps) {
  const formId = useId();
  return (
    <Dialog
      className={styles.choiceDialog}
      open={props.open}
      onClose={props.onClose}
      title={props.title}
      description={props.description}
      actions={
        <>
          <Button onClick={props.onClose}>
            <Trans comment="Button that leaves a dialog without doing anything">Abbrechen</Trans>
          </Button>
          <Button variant="primary" type="submit" form={formId}>
            {props.confirmLabel}
          </Button>
        </>
      }
    >
      {props.open && <ChoiceForm id={formId} {...props} />}
    </Dialog>
  );
}

/** The dialog's form, recreated each time it opens, so nothing is chosen at first. */
function ChoiceForm(props: ChoiceDialogProps & { id: string }) {
  const [chosenValue, setChosenValue] = useState<string | null>(null);
  const [hasTriedSubmit, setHasTriedSubmit] = useState(false);
  const submitForm = (event: FormEvent) => {
    event.preventDefault();
    setHasTriedSubmit(true);
    if (chosenValue) props.onChoose(chosenValue);
  };
  return (
    <form id={props.id} onSubmit={submitForm}>
      <RadioGroup legend={props.legend} value={chosenValue} onChange={setChosenValue} choices={props.choices} />
      {hasTriedSubmit && !chosenValue && (
        <p role="alert" className={styles.missingChoice}>
          {props.missingChoiceText}
        </p>
      )}
      {props.error && <ErrorNote error={props.error} />}
    </form>
  );
}
