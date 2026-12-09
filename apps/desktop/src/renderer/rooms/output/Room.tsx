/**
 * Room “Ausgabe” (output): folder, video settings, history and citing. Still empty; the room is built in stage 8 of the
 * implementation plan (#251). What the old UI did well here in the small is listed in `docs/redesign/bestandsliste.md`.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { Placeholder } from "../../ui/index.ts";

/** Room “Ausgabe” (output) of a session; still a placeholder. */
export function OutputRoom({ sessionId }: { sessionId: string }) {
  const { t } = useLingui();
  return (
    <Placeholder heading="h2" title={t`Ausgabe`}>
      <Trans comment="Placeholder of a room not built yet; {sessionId}: internal id of the session">
        Hier entsteht: Ordner, Videoeinstellungen, Verlauf und Zitieren. Einsatz {sessionId}.
      </Trans>
    </Placeholder>
  );
}
