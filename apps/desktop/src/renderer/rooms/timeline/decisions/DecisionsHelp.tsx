import { Trans } from "@lingui/react/macro";
import { TaskHelp } from "../taskPanel/TaskHelp.tsx";

/**
 * “Wie funktioniert das?” of the task “Zu entscheiden”: what the decision points are and that every decision can be
 * taken back, on the sheet all tasks share (`TaskHelp`).
 *
 * @param props.id The id the link in the head of the task panel names.
 */
export function DecisionsHelp({ id }: { id: string }) {
  return (
    <TaskHelp
      id={id}
      handbookSection="sec-widersprueche"
      heading={
        <Trans comment="Heading of the short explanation of the task “Zu entscheiden”">So entscheidest du</Trans>
      }
    >
      <p>
        <Trans comment="Short explanation of the task “Zu entscheiden”, first paragraph">
          Hier steht, was Feldspur nicht allein klären kann: Zeitbelege einer Datei, die verschiedene Uhrzeiten nennen,
          und Dateien ohne Uhrzeit. Öffne einen Punkt, sieh dir an, was jede Wahl für die Lage der Datei bedeutet, und
          halte fest, was gilt.
        </Trans>
      </p>
      <p>
        <Trans comment="Short explanation of the task “Zu entscheiden”, second paragraph">
          Jede Entscheidung steht mit deiner Begründung im Begleitprotokoll und lässt sich unter „Entschieden“
          zurücknehmen. Was auf eine Uhr wartet, klärst du bei den Uhren.
        </Trans>
      </p>
    </TaskHelp>
  );
}
