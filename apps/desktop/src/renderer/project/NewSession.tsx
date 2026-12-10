/**
 * The dialog “Neuer Einsatz”, which creates a session from anywhere in the project. The form itself is
 * `NewSessionForm`.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useId } from "react";
import { Button, Dialog } from "../ui/index.ts";
import { CreateButton, NewSessionForm, useNewSession } from "./NewSessionForm.tsx";

/**
 * The dialog “Neuer Einsatz”: name, date and place of a new session. On “Einsatz anlegen” the session is created and
 * opened in its first room. The caller holds `open`; the fields start fresh every time the dialog opens.
 */
export function NewSession(props: { open: boolean; onClose: () => void }) {
  const { t } = useLingui();
  const formId = useId();
  return (
    <Dialog
      open={props.open}
      onClose={props.onClose}
      dismiss="esc"
      title={t({ comment: "Heading of the dialog that creates a session", message: "Neuer Einsatz" })}
      description={<Trans>Ein Einsatz ist ein Tag im Feld. Alles hier kannst du später ändern.</Trans>}
      actions={
        <>
          <Button onClick={props.onClose}>
            <Trans comment="Button that leaves a dialog without doing anything">Abbrechen</Trans>
          </Button>
          <CreateButton form={formId} />
        </>
      }
    >
      {props.open && <DialogForm id={formId} onDone={props.onClose} />}
    </Dialog>
  );
}

/** The dialog's form, made anew each time the dialog opens, so it starts empty. */
function DialogForm(props: { id: string; onDone: () => void }) {
  const form = useNewSession(props.onDone);
  return <NewSessionForm form={form} id={props.id} />;
}
