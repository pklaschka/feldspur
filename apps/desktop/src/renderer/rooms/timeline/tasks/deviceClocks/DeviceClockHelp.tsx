import { Trans } from "@lingui/react/macro";
import { TaskHelp } from "../taskParts/index.ts";

/** The handbook's section on syncing clocks (`handbook/includes/_handbuch-abgleichen.qmd`). */
const SYNC_SECTION = "sec-abgleichen";

/**
 * “Wie funktioniert das?” for the task “Uhren”: a small sheet (`TaskHelp`) that floats at its link in the head of the
 * task panel and says in three paragraphs how the clocks are synced and how the next session makes it easy, with a link
 * to the handbook's section on it. The link names it by `id`.
 */
export function DeviceClockHelp({ id }: { id: string }) {
  return (
    <TaskHelp
      id={id}
      handbookSection={SYNC_SECTION}
      heading={
        <Trans comment="Heading of the short explanation of how clocks are synced">So gleichst du die Uhren ab</Trans>
      }
    >
      <p>
        <Trans comment="Explanation of syncing clocks, first paragraph. “Referenzuhr” and “Anker” are set bold.">
          Jedes Gerät hat seine eigene Uhr, und keine geht genau. Eine gilt als <b>Referenzuhr</b>, meist der
          Audiorekorder. Jedes andere Gerät braucht einen <b>Anker</b>: einen Moment, der in zwei Quellen vorkommt, etwa
          ein Satz oder eine Tür, die zufällt.
        </Trans>
      </p>
      <p>
        <Trans comment="Explanation of syncing clocks, second paragraph">
          Haben beide Geräte Ton, schlägt Feldspur den Anker vor und du hörst nach. Ohne Ton zeigst du den Moment
          selbst. Fertig ist die Aufgabe, wenn bei jedem Gerät eine Abweichung steht oder „Uhr stimmt“.
        </Trans>
      </p>
      <p>
        <Trans comment="Explanation of syncing clocks, third paragraph: how to record next time so that the clocks are easy to sync. “Einsatz” is a session in the field.">
          Tipp für den nächsten Einsatz: Lass jedes Gerät, sobald du es startest, kurz zusammen mit den anderen laufen
          und sag dabei Datum, Uhrzeit, Ort und Beteiligte an. Daran lassen sich die Uhren leicht abgleichen. Schreibt
          ein Gerät keine Uhrzeit mit, wiederhole das nach jedem Wechsel der Speicherkarte.
        </Trans>
      </p>
    </TaskHelp>
  );
}
