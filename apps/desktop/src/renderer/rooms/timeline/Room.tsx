/**
 * Raum „Zeitachse“: Uhren abgleichen, Tagebuch einordnen und Widersprüche entscheiden. Noch leer; der Raum entsteht in Stufe 4 und 5 des Umsetzungsplans (#251). Was die alte
 * Oberfläche hier im Kleinen gut machte, steht in `docs/redesign/bestandsliste.md`.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { Placeholder } from "../../ui/index.ts";

/** Raum „Zeitachse“ eines Einsatzes; noch Platzhalter. */
export function TimelineRoom(props: { sessionId: string }) {
  const { t } = useLingui();
  return (
    <Placeholder title={t`Zeitachse`}>
      <Trans>
        Hier entsteht: Uhren abgleichen, Tagebuch einordnen und Widersprüche entscheiden. Einsatz {props.sessionId}.
      </Trans>
    </Placeholder>
  );
}
