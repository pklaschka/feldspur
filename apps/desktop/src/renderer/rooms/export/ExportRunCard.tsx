import { Trans, useLingui } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import type { ExportRun, ProjectInfo } from "../../../shared/api.ts";
import { formatDay } from "../../i18n/index.ts";
import { getExportRunQuery, usePlatform } from "../../platform/index.ts";
import { Progress } from "../../ui/index.ts";
import { EXPORT_STEP_TEXT } from "./exportStepText.ts";
import styles from "./ExportRunCard.module.css";

/** The title of the card: that the export runs or winds down; while all sessions are exported, which one it is at. */
function ExportRunTitle(props: { exportRun: ExportRun }) {
  const { exportRun } = props;
  if (exportRun.isCancelling)
    return (
      <Trans comment="Title of the small card in the bar on the left after the export was cancelled, while it winds down">
        Ausgabe bricht ab
      </Trans>
    );
  if (exportRun.exportRunKind === "project" && exportRun.projectSessions) {
    const sessionCount = exportRun.projectSessions.length;
    const endedCount = exportRun.projectSessions.filter(({ outcome }) => outcome.outcomeKind !== "pending").length;
    const sessionNumber = Math.min(sessionCount, endedCount + 1);
    return (
      <Trans comment="Title of the small card in the bar on the left while all sessions are exported; both are numbers">
        Ausgabe läuft · {sessionNumber} von {sessionCount}
      </Trans>
    );
  }
  return <Trans comment="Title of the small card in the bar on the left while an export runs">Ausgabe läuft</Trans>;
}

/**
 * The running export as a small card for the bar on the left, visible in every room and on every page: that an
 * export runs, of which session (day and title) and at which step, and a bar. The card is a link to that session's
 * room “Ausgabe”, where the export can be cancelled; between two sessions of “Alle Einsätze ausgeben” it leads to the
 * overview. Draws nothing while no export runs.
 *
 * @param props.sessions The project's sessions, for the name of the one being exported.
 */
export function ExportRunCard(props: { sessions: ProjectInfo["sessions"] }) {
  const { i18n, t } = useLingui();
  const platform = usePlatform();
  const exportRun = useQuery(getExportRunQuery(platform)).data ?? null;
  if (!exportRun) return null;
  const session = props.sessions.find((projectSession) => projectSession.id === exportRun.sessionId);
  const stepName = exportRun.exportProgress ? t(EXPORT_STEP_TEXT[exportRun.exportProgress.exportStep]) : null;
  const content: ReactNode = (
    <>
      <p>
        <strong>
          <ExportRunTitle exportRun={exportRun} />
        </strong>
      </p>
      {(session || stepName) && (
        <p className={styles.sessionAndStep}>
          {session && (
            <>
              <time dateTime={session.date}>{formatDay(session.date, i18n.locale)}</time> {session.title}
            </>
          )}
          {session && stepName && " · "}
          {stepName}
        </p>
      )}
      <Progress label={t`Fortschritt der Ausgabe`} value={exportRun.doneFraction} className={styles.progressBar} />
    </>
  );
  return exportRun.sessionId ? (
    <Link
      to="/session/$sessionId/$room"
      params={{ sessionId: exportRun.sessionId, room: "export" }}
      className={styles.exportRunCard}
    >
      {content}
    </Link>
  ) : (
    <Link to="/overview" className={styles.exportRunCard}>
      {content}
    </Link>
  );
}
