/**
 * Raum „Vorschau“: die Montage ansehen, wie sie später im Viewer steht. Noch leer; der Raum entsteht in Stufe 7 des Umsetzungsplans (#251). Was die alte
 * Oberfläche hier im Kleinen gut machte, steht in `docs/redesign/bestandsliste.md`.
 */
import { Placeholder } from "../../ui/index.ts";

export function PreviewRoom(props: { sessionId: string }) {
  return (
    <Placeholder title="Vorschau">
      Hier entsteht: die Montage ansehen, wie sie später im Viewer steht. Einsatz {props.sessionId}.
    </Placeholder>
  );
}
