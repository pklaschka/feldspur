/**
 * Raum „Material“: Einsammeln, Geräte, Zeitbelege und Originale. Noch leer; der Raum entsteht in Stufe 3 des Umsetzungsplans (#251). Was die alte
 * Oberfläche hier im Kleinen gut machte, steht in `docs/redesign/bestandsliste.md`.
 */
import { Placeholder } from "../../ui/index.ts";

export function MaterialRoom(props: { sessionId: string }) {
  return (
    <Placeholder title="Material">
      Hier entsteht: Einsammeln, Geräte, Zeitbelege und Originale. Einsatz {props.sessionId}.
    </Placeholder>
  );
}
