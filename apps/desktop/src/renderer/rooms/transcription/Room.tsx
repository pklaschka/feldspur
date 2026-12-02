/**
 * Raum „Transkription“: Mitschreiben, Tagebuch abtippen, Import und Notizen. Noch leer; der Raum entsteht in Stufe 6 des Umsetzungsplans (#251). Was die alte
 * Oberfläche hier im Kleinen gut machte, steht in `docs/redesign/bestandsliste.md`.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { Placeholder } from "../../ui/index.ts";

/** Raum „Transkription“ eines Einsatzes; noch Platzhalter. */
export function TranscriptionRoom(props: { sessionId: string }) {
  const { t } = useLingui();
  return (
    <Placeholder title={t`Transkription`}>
      <Trans>Hier entsteht: Mitschreiben, Tagebuch abtippen, Import und Notizen. Einsatz {props.sessionId}.</Trans>
    </Placeholder>
  );
}
