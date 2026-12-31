/** One session in the dialog “Alle Einsätze ausgeben” (`ProjectExportDialog.tsx`): its box, its state, its size. */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import type { ProjectExportState, SessionInProjectExportOverview } from "../../../shared/api/index.ts";
import { formatBytes, formatDate, formatExportSize } from "../../i18n/index.ts";
import { Checkbox, NoValue } from "../../ui/index.ts";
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
  const { title, plainDateString, exportState, nothingToExportReason, deletedSizeBytes } = props.session;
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
          {plainDateString !== null && (
            <>
              <time dateTime={plainDateString}>{formatDate(plainDateString, i18n.locale, { isShort: true })}</time>{" "}
            </>
          )}
          {title}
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
        <ExportSize session={props.session} />
      </small>
    </li>
  );
}

/** Whether a session has something new to write, so that it can be chosen and is from the start. */
export function isSessionChoosable({ exportState }: SessionInProjectExportOverview): boolean {
  return exportState === "never" || exportState === "stale";
}

/** How much an export of the session would write; a dash where that is nothing or not known. */
function ExportSize({ session }: { session: SessionInProjectExportOverview }) {
  const { i18n } = useLingui();
  if (!isSessionChoosable(session))
    return (
      <NoValue>
        <Trans comment="Read out by screen readers in place of a dash, where the size of a session's export stands: nothing would be written for this session">
          nichts zu schreiben
        </Trans>
      </NoValue>
    );
  if (session.sizeBytes === null)
    return (
      <NoValue>
        <Trans comment="Read out by screen readers in place of a dash, where the size of a session's export stands">
          Größe unbekannt
        </Trans>
      </NoValue>
    );
  return formatExportSize(session.sizeBytes, i18n.locale);
}
