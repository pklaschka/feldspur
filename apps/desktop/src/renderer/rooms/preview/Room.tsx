/**
 * Room “Vorschau” (preview): watch the montage as it will later appear in the viewer. Still empty; the room is built in
 * stage 7 of the implementation plan (#251). What the old UI did well here in the small is listed in
 * `docs/redesign/bestandsliste.md`.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { Placeholder } from "../../ui/index.ts";

/** Room “Vorschau” (preview) of a session; still a placeholder. */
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
