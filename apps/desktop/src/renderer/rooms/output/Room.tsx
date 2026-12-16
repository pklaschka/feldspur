/**
 * Room “Ausgabe” (output): the place for folder, video settings, history and citing. None of that is
 * built, so the room shows a placeholder. What the old UI did well here in the small is listed in `docs/redesign/bestandsliste.md`.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { Placeholder } from "../../ui/index.ts";

/** Room “Ausgabe” (output) of a session: a placeholder, since the room is not built. */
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
