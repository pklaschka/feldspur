/**
 * Raum „Vorschau“: die Montage ansehen, wie sie später im Viewer steht. Noch leer; der Raum entsteht in Stufe 7 des Umsetzungsplans (#251). Was die alte
 * Oberfläche hier im Kleinen gut machte, steht in `docs/redesign/bestandsliste.md`.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { Placeholder } from "../../ui/index.ts";

/** Raum „Vorschau“ eines Einsatzes; noch Platzhalter. */
export function PreviewRoom(props: { sessionId: string }) {
  const { t } = useLingui();
  return (
    <Placeholder title={t`Vorschau`}>
      <Trans>Hier entsteht: die Montage ansehen, wie sie später im Viewer steht. Einsatz {props.sessionId}.</Trans>
    </Placeholder>
  );
}
