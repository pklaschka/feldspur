/**
 * Room “Transkription” (transcription): a placeholder for the room that is not built, where recordings are
 * transcribed, the diary is typed up, transcripts are imported and notes are taken. What the old UI did well here in
 * the small is listed in `docs/redesign/bestandsliste.md`.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { Placeholder } from "../../ui/index.ts";

/** Room “Transkription” (transcription) of a session: a placeholder, since the room is not built. */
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
