/**
 * The question before a session is deleted: what goes and what stays. Deleting is one step of the history; afterwards
 * a message offers “Rückgängig” (`shell/History.tsx`).
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useState } from "react";
import type { ProjectInfo } from "../../shared/api.ts";
import { ErrorNote } from "../errors/index.ts";
import { Button, Dialog } from "../ui/index.ts";
import { useSessions } from "./useSessions.ts";

type Session = ProjectInfo["sessions"][number];

/**
 * The dialog that asks before a session is deleted. It says what goes with the session (sources, time evidence,
 * anchors, diary entries, transcript, notes) and what stays (the original files and earlier exports), and that the
 * step can be undone. Confirming deletes the session as one undo step.
 *
 * @param props.session The session to delete; `undefined` keeps the dialog closed.
 * @param props.onDeleted Called with the session's id once it is gone.
 */
export function DeleteSession(props: {
  session: Session | undefined;
  onClose: () => void;
  onDeleted: (sessionId: string) => void;
}) {
  const { t } = useLingui();
  const { remove } = useSessions();
  const { session } = props;
  // While the dialog closes, it still names the session it asked about.
  const [last, setLast] = useState(session);
  if (session && session !== last) setLast(session);
  const title = (session ?? last)?.title ?? "";
  const leave = () => {
    remove.reset();
    props.onClose();
  };
  return (
    <Dialog
      open={Boolean(session)}
      onClose={leave}
      size="sm"
      title={t({
        comment: "Heading of the question before deleting a session; {title}: its name",
        message: `Einsatz „${title}“ löschen?`,
      })}
      description={
        <Trans>
          Der Einsatz verschwindet aus dem Projekt, mit seinen Quellen, Zeitbelegen, Ankern, Tagebucheinträgen, der
          Transkription und den Notizen. Die Originaldateien und frühere Ausgaben bleiben, wo sie sind. Rückgängig
          machen lässt es sich, bis du neues Material einsammelst oder analysierst.
        </Trans>
      }
      actions={
        <>
          <Button data-autofocus onClick={leave}>
            <Trans comment="Button that leaves a dialog without doing anything">Abbrechen</Trans>
          </Button>
          <Button
            variant="primary"
            disabled={remove.isPending}
            onClick={() => session && remove.mutate(session.id, { onSuccess: () => props.onDeleted(session.id) })}
          >
            <Trans comment="Button that confirms deleting the session">Einsatz löschen</Trans>
          </Button>
        </>
      }
    >
      {remove.error && <ErrorNote error={remove.error} />}
    </Dialog>
  );
}
