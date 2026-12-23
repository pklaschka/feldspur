/** One session in the dialog “Alle Einsätze ausgeben” (`ProjectOutputDialog.tsx`): its box, its state, its size. */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Plural, useLingui } from "@lingui/react/macro";
import type { ProjectExportState, ProjectOutputSession } from "../../shared/api.ts";
import { formatDay, formatOutputSize } from "../i18n/index.ts";
import { Checkbox } from "../ui/index.ts";
import styles from "./ProjectOutputSessionRow.module.css";

/** What the row says about the session's last export. */
const EXPORT_STATE_TEXT = {
  current: msg({
    comment: "Dialog that exports all sessions, after a session's name: the folder is up to date, nothing is written",
    message: "Ausgabe aktuell, bleibt liegen",
  }),
  never: msg({
    comment: "Dialog that exports all sessions, after a session's name",
    message: "noch nicht ausgegeben",
  }),
  stale: msg({
    comment: "Dialog that exports all sessions, after a session's name: something changed since the last export",
    message: "Ausgabe veraltet",
  }),
  empty: msg({
    comment: "Dialog that exports all sessions, after a session's name: there is nothing to export",
    message: "noch kein Material",
  }),
} as const satisfies Record<ProjectExportState, MessageDescriptor>;

/**
 * The row of a session. One whose output is current cannot be chosen, since nothing would be written; one without
 * material is locked.
 *
 * @param props.openWorkCount How much is still open in the session; nothing is said about 0.
 */
export function ProjectOutputSessionRow(props: {
  session: ProjectOutputSession;
  isChosen: boolean;
  openWorkCount: number;
  onChosenChange: (isChosen: boolean) => void;
}) {
  const { i18n } = useLingui();
  const { title, plainDateString, exportState, sizeBytes } = props.session;
  const { openWorkCount } = props;
  const isWritten = exportState === "never" || exportState === "stale";
  return (
    <li className={styles.projectOutputSessionRow}>
      <Checkbox
        className={styles.choice}
        checked={props.isChosen}
        disabled={exportState === "current"}
        locked={exportState === "empty" ? "off" : undefined}
        onChange={props.onChosenChange}
      >
        <strong className={styles.title}>
          {formatDay(plainDateString, i18n.locale)} {title}
        </strong>{" "}
        <span className={styles.state}>
          {i18n._(EXPORT_STATE_TEXT[exportState])}
          {openWorkCount > 0 && (
            <>
              {" · "}
              <Plural
                comment="Dialog that exports all sessions: how much of the list “Offen” is still open in the session"
                value={openWorkCount}
                one="# Punkt offen"
                other="# Punkte offen"
              />
            </>
          )}
        </span>
      </Checkbox>
      <span className={styles.size}>
        {isWritten && sizeBytes !== null ? formatOutputSize(sizeBytes, i18n.locale) : "–"}
      </span>
    </li>
  );
}
