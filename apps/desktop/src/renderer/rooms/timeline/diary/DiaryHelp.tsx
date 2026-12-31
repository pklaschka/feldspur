import { Trans } from "@lingui/react/macro";
import { TaskHelp } from "../taskPanel/TaskHelp.tsx";

/** The handbook's section on the field diary (`handbuch/bausteine/_handbuch-tagebuch.qmd`). */
const DIARY_SECTION = "sec-tagebuch";

/**
 * “Wie funktioniert das?” for the task “Tagebuch”: a small sheet (`TaskHelp`) that floats at its link in the head of
 * the task panel and says in two paragraphs how the entries of the diary are put in their places, with a link to the
 * handbook's section on it. The link names it by `id`.
 */
export function DiaryHelp({ id }: { id: string }) {
  return (
    <TaskHelp
      id={id}
      handbookSection={DIARY_SECTION}
      heading={
        <Trans comment="Heading of the short explanation of the task “Tagebuch” of the time axis">
          So ordnest du das Tagebuch ein
        </Trans>
      }
    >
      <p>
        <Trans comment="Explanation of the task “Tagebuch”, first paragraph. “Rahmen” and “Notiert um” are set bold.">
          Geh die Scanseiten der Reihe nach durch. Zieh um jeden Eintrag einen <b>Rahmen</b> und trag ein, wann er
          notiert wurde (<b>Notiert um</b>). Damit steht er auf der Zeitachse. Abgetippt wird später, in der
          Transkription.
        </Trans>
      </p>
      <p>
        <Trans comment="Explanation of the task “Tagebuch”, second paragraph. “Kontext” and “Randnotiz” are set bold.">
          Was keine Uhrzeit hat, etwa ein Lageplan, führst du als <b>Kontext</b>. Eine <b>Randnotiz</b> hängt an einem
          Eintrag mit Uhrzeit. Fertig ist eine Scanseite, wenn jeder Eintrag darauf seine Uhrzeit hat, oder wenn du sie
          als leer markierst.
        </Trans>
      </p>
    </TaskHelp>
  );
}
