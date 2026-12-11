/**
 * A dialog of the room “Material” that asks for one of a few files or devices and then acts: the shape that joining
 * an image to a page, continuing a recording and merging devices share.
 */
import { Trans } from "@lingui/react/macro";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { ErrorNote } from "../../errors/index.ts";
import { Button, Dialog, RadioGroup } from "../../ui/index.ts";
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
  options: readonly { value: string; label: ReactNode; description?: ReactNode }[];
  /** Text of the button that acts (“Zusammenlegen”). */
  confirm: ReactNode;
  /** Said when the dialog is sent without a choice. */
  missing: ReactNode;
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
            {props.confirm}
          </Button>
        </>
      }
    >
      {props.open && <Choice id={formId} {...props} />}
    </Dialog>
  );
}

/** The dialog's form, made anew each time it opens, so nothing is chosen at first. */
function Choice(props: ChoiceDialogProps & { id: string }) {
  const [chosen, setChosen] = useState<string | null>(null);
  const [submitTried, setSubmitTried] = useState(false);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitTried(true);
    if (chosen) props.onChoose(chosen);
  };
  return (
    <form id={props.id} className={styles.choiceDialog} onSubmit={submit}>
      <RadioGroup legend={props.legend} value={chosen} onChange={setChosen} options={props.options} />
      {submitTried && !chosen && (
        <p role="alert" className={styles.missing}>
          {props.missing}
        </p>
      )}
      {props.error && <ErrorNote error={props.error} />}
    </form>
  );
}
