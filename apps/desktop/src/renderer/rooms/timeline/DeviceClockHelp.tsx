import { Trans } from "@lingui/react/macro";
import { TaskHelp } from "./TaskHelp.tsx";

/** The handbook's section on syncing clocks (`handbuch/_handbuch-abgleichen.qmd`). */
const SYNC_SECTION = "sec-abgleichen";

/**
 * “Wie funktioniert das?” for the task “Uhren”: a small sheet that floats at its link in the head of the task panel
 * and says in two paragraphs how the clocks are synced, with a link to the handbook's section on it. The link names it by `id`; Esc, its close button and a click
 * elsewhere close it. Opening moves the focus onto the sheet, closing gives it back to the link.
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
          ein Klatschen oder ein Satz.
        </Trans>
      </p>
      <p>
        <Trans comment="Explanation of syncing clocks, second paragraph">
          Haben beide Geräte Ton, schlägt Feldspur den Anker vor und du hörst nach. Ohne Ton zeigst du den Moment
          selbst. Fertig ist die Aufgabe, wenn bei jedem Gerät eine Abweichung steht oder „Uhr stimmt“.
        </Trans>
      </p>
    </TaskHelp>
  );
}
