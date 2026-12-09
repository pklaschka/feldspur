/**
 * Room “Material”: collecting, devices, time evidence and originals. Still empty; the room is built in stage 3 of the
 * implementation plan (#251). What the old UI did well here in the small is listed in `docs/redesign/bestandsliste.md`.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { Placeholder } from "../../ui/index.ts";

/** Room “Material” of a session; still a placeholder. */
export function MaterialRoom({ sessionId }: { sessionId: string }) {
  const { t } = useLingui();
  return (
    <Placeholder heading="h2" title={t`Material`}>
      <Trans comment="Placeholder of a room not built yet; {sessionId}: internal id of the session">
        Hier entsteht: Einsammeln, Geräte, Zeitbelege und Originale. Einsatz {sessionId}.
      </Trans>
    </Placeholder>
  );
}
