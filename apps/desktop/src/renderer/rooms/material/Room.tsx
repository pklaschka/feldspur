/**
 * Raum „Material“: Einsammeln, Geräte, Zeitbelege und Originale. Noch leer; der Raum entsteht in Stufe 3 des Umsetzungsplans (#251). Was die alte
 * Oberfläche hier im Kleinen gut machte, steht in `docs/redesign/bestandsliste.md`.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { Placeholder } from "../../ui/index.ts";

/** Raum „Material“ eines Einsatzes; noch Platzhalter. */
export function MaterialRoom(props: { sessionId: string }) {
  const { t } = useLingui();
  return (
    <Placeholder title={t`Material`}>
      <Trans>Hier entsteht: Einsammeln, Geräte, Zeitbelege und Originale. Einsatz {props.sessionId}.</Trans>
    </Placeholder>
  );
}
