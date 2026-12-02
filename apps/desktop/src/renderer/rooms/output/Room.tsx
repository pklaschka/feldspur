/**
 * Raum „Ausgabe“: Ordner, Videoeinstellungen, Verlauf und Zitieren. Noch leer; der Raum entsteht in Stufe 8 des Umsetzungsplans (#251). Was die alte
 * Oberfläche hier im Kleinen gut machte, steht in `docs/redesign/bestandsliste.md`.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { Placeholder } from "../../ui/index.ts";

/** Raum „Ausgabe“ eines Einsatzes; noch Platzhalter. */
export function OutputRoom(props: { sessionId: string }) {
  const { t } = useLingui();
  return (
    <Placeholder title={t`Ausgabe`}>
      <Trans>Hier entsteht: Ordner, Videoeinstellungen, Verlauf und Zitieren. Einsatz {props.sessionId}.</Trans>
    </Placeholder>
  );
}
