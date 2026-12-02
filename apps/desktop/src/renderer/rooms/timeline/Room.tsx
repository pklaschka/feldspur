/**
 * Raum „Zeitachse“: Uhren abgleichen, Tagebuch einordnen und Widersprüche entscheiden. Noch leer; der Raum entsteht in Stufe 4 und 5 des Umsetzungsplans (#251). Was die alte
 * Oberfläche hier im Kleinen gut machte, steht in `docs/redesign/bestandsliste.md`.
 */
import { Placeholder } from "../../ui/index.ts";

export function TimelineRoom(props: { sessionId: string }) {
  return (
    <Placeholder title="Zeitachse">
      Hier entsteht: Uhren abgleichen, Tagebuch einordnen und Widersprüche entscheiden. Einsatz {props.sessionId}.
    </Placeholder>
  );
}
