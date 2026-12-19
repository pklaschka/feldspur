/**
 * Room “Vorschau” (preview): a placeholder for the room that is not built, where the montage can be watched as it
 * appears in the viewer. What the old UI did well here in the small is listed in `docs/redesign/bestandsliste.md`.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { Placeholder } from "../../ui/index.ts";

/** Room “Vorschau” (preview) of a session: a placeholder, since the room is not built. */
export function PreviewRoom({ sessionId }: { sessionId: string }) {
  const { t } = useLingui();
  return (
    <Placeholder heading="h2" title={t`Vorschau`}>
      <Trans comment="Placeholder of a room not built yet; {sessionId}: internal id of the session">
        Hier entsteht: die Montage ansehen, wie sie später im Viewer steht. Einsatz {sessionId}.
      </Trans>
    </Placeholder>
  );
}
