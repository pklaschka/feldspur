/**
 * The question before a session is deleted: what goes and what stays. Deleting is one step of the history; afterwards
 * a message offers “Rückgängig” (`shell/History.tsx`).
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useState } from "react";
import type { ProjectSession } from "../../shared/api.ts";
import { ErrorNote } from "../errors/index.ts";
import { Button, Dialog } from "../ui/index.ts";
import { useSessionMutations } from "./useSessionMutations.ts";

/**
 * The dialog that asks before a session is deleted. It says what goes with the session (sources, time evidence,
 * anchors, diary entries, transcript, notes) and what stays (the original files and earlier exports), and that the
 * step can be undone. Confirming deletes the session as one undo step.
 *
 * @param props.session The session to delete; `undefined` keeps the dialog closed.
 * @param props.onDeleted Called with the session's id once it is gone.
 */
export function DeleteSession(props: {
  session: ProjectSession | undefined;
  onClose: () => void;
  onDeleted: (sessionId: string) => void;
}) {
  const { t } = useLingui();
  const { deleteSessionMutation } = useSessionMutations();
  const { session } = props;
  // While the dialog closes, it still names the session it asked about.
  const [last, setLast] = useState(session);
  if (session && session !== last) setLast(session);
  const sessionTitle = (session ?? last)?.title ?? "";
  const leave = () => {
    deleteSessionMutation.reset();
    props.onClose();
  };
  return (
    <Dialog
      open={Boolean(session)}
      onClose={leave}
      size="sm"
      title={t({
        comment: "Heading of the question before deleting a session; {sessionTitle}: its name",
        message: `Einsatz „${sessionTitle}“ löschen?`,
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
            disabled={deleteSessionMutation.isPending}
            onClick={() =>
              session && deleteSessionMutation.mutate(session.id, { onSuccess: () => props.onDeleted(session.id) })
            }
          >
            <Trans comment="Button that confirms deleting the session">Einsatz löschen</Trans>
          </Button>
        </>
      }
    >
      {deleteSessionMutation.error && <ErrorNote error={deleteSessionMutation.error} />}
    </Dialog>
  );
}
