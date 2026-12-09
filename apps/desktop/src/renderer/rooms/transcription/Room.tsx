/**
 * Room “Transkription” (transcription): transcribing, typing up the diary, import and notes. Still empty; the room is
 * built in stage 6 of the implementation plan (#251). What the old UI did well here in the small is listed in
 * `docs/redesign/bestandsliste.md`.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { Placeholder } from "../../ui/index.ts";

/** Room “Transkription” (transcription) of a session; still a placeholder. */
export function TranscriptionRoom({ sessionId }: { sessionId: string }) {
  const { t } = useLingui();
  return (
    <Placeholder heading="h2" title={t`Transkription`}>
      <Trans comment="Placeholder of a room not built yet; {sessionId}: internal id of the session">
        Hier entsteht: Mitschreiben, Tagebuch abtippen, Import und Notizen. Einsatz {sessionId}.
      </Trans>
    </Placeholder>
  );
}
