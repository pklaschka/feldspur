/** One session in the dialog “Alle Einsätze ausgeben” (`ProjectExportDialog.tsx`): its box, its state, its size. */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import type { ProjectExportState, SessionInProjectExportOverview } from "../../shared/api.ts";
import { formatBytes, formatDay, formatExportSize } from "../i18n/index.ts";
import { Checkbox } from "../ui/index.ts";
import { NOTHING_TO_EXPORT_TEXT } from "./projectExportTexts.ts";
import styles from "./ProjectExportSessionRow.module.css";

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
} as const satisfies Record<Exclude<ProjectExportState, "empty">, MessageDescriptor>;

/** Whether a session has something new to write, so that it can be chosen and is from the start. */
export const isSessionChoosable = ({ exportState }: SessionInProjectExportOverview): boolean =>
  exportState === "never" || exportState === "stale";

/**
 * The row of a session. One whose export is current cannot be chosen, since nothing would be written; one with nothing
 * to export is locked and says why. While chosen, the row says how much its export deletes.
 *
 * @param props.openWorkCount How much is still open in the session; nothing is said about 0.
 */
export function ProjectExportSessionRow(props: {
  session: SessionInProjectExportOverview;
  isChosen: boolean;
  openWorkCount: number;
  onChosenChange: (isChosen: boolean) => void;
}) {
  const { i18n } = useLingui();
  const { title, plainDateString, exportState, nothingToExportReason, sizeBytes, deletedSizeBytes } = props.session;
  const { openWorkCount, isChosen } = props;
  const deletedSize = isChosen && deletedSizeBytes !== null ? formatBytes(deletedSizeBytes, i18n.locale) : null;
  return (
    <li className={styles.projectExportSessionRow}>
      <Checkbox
        className={styles.choice}
        checked={isChosen}
        disabled={exportState === "current"}
        locked={exportState === "empty"}
        onChange={props.onChosenChange}
      >
        <strong className={styles.title}>
          <time dateTime={plainDateString}>{formatDay(plainDateString, i18n.locale)}</time> {title}
        </strong>{" "}
        <small className={styles.state}>
          {i18n._(
            exportState === "empty"
              ? NOTHING_TO_EXPORT_TEXT[nothingToExportReason ?? "noMaterial"]
              : EXPORT_STATE_TEXT[exportState],
          )}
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
          {deletedSize && (
            <>
              {" · "}
              <Trans comment="Dialog that exports all sessions, after a session's name: files of its last export whose tick was taken away in the defaults are deleted; {deletedSize}: like “2,1 GB”">
                löscht {deletedSize} an Dateien ohne Häkchen
              </Trans>
            </>
          )}
        </small>
      </Checkbox>
      <small className={styles.size}>
        {isSessionChoosable(props.session) && sizeBytes !== null ? formatExportSize(sizeBytes, i18n.locale) : "–"}
      </small>
    </li>
  );
}
