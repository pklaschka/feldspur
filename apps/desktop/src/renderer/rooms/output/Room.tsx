/**
 * Raum „Ausgabe“: Ordner, Videoeinstellungen, Verlauf und Zitieren. Noch leer; der Raum entsteht in Stufe 8 des Umsetzungsplans (#251). Was die alte
 * Oberfläche hier im Kleinen gut machte, steht in `docs/redesign/bestandsliste.md`.
 */
import { Placeholder } from "../../ui/index.ts";

export function OutputRoom(props: { sessionId: string }) {
  return (
    <Placeholder title="Ausgabe">
      Hier entsteht: Ordner, Videoeinstellungen, Verlauf und Zitieren. Einsatz {props.sessionId}.
    </Placeholder>
  );
}
