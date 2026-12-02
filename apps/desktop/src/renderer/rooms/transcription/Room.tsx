/**
 * Raum „Transkription“: Mitschreiben, Tagebuch abtippen, Import und Notizen. Noch leer; der Raum entsteht in Stufe 6 des Umsetzungsplans (#251). Was die alte
 * Oberfläche hier im Kleinen gut machte, steht in `docs/redesign/bestandsliste.md`.
 */
import { Placeholder } from "../../ui/index.ts";

export function TranscriptionRoom(props: { sessionId: string }) {
  return (
    <Placeholder title="Transkription">
      Hier entsteht: Mitschreiben, Tagebuch abtippen, Import und Notizen. Einsatz {props.sessionId}.
    </Placeholder>
  );
}
