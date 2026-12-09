/**
 * Room “Ausgabe” (output): folder, video settings, history and citing. Still empty; the room is built in stage 8 of the
 * implementation plan (#251). What the old UI did well here in the small is listed in `docs/redesign/bestandsliste.md`.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { Placeholder } from "../../ui/index.ts";

/** Room “Ausgabe” (output) of a session; still a placeholder. */
export function OutputRoom(props: { sessionId: string }) {
  const { t } = useLingui();
  return (
    <Placeholder heading="h2" title={t`Ausgabe`}>
      <Trans>Hier entsteht: Ordner, Videoeinstellungen, Verlauf und Zitieren. Einsatz {props.sessionId}.</Trans>
    </Placeholder>
  );
}
