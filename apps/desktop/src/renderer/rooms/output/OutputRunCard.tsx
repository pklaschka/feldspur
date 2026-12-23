import { Trans, useLingui } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import type { OutputRun, ProjectInfo } from "../../../shared/api.ts";
import { formatDay } from "../../i18n/index.ts";
import { getOutputRunQuery, usePlatform } from "../../platform/index.ts";
import { Progress } from "../../ui/index.ts";
import { EXPORT_STEP_TEXT } from "./exportStepText.ts";
import styles from "./OutputRunCard.module.css";

/** The title of the card: that the export runs or winds down; while all sessions are exported, which one it is at. */
function OutputRunTitle(props: { outputRun: OutputRun }) {
  const { outputRun } = props;
  if (outputRun.isCancelling)
    return (
      <Trans comment="Title of the small card in the bar on the left after the export was cancelled, while it winds down">
        Ausgabe bricht ab
      </Trans>
    );
  if (outputRun.kind === "project" && outputRun.projectSessions) {
    const sessionCount = outputRun.projectSessions.length;
    const endedCount = outputRun.projectSessions.filter(({ outcome }) => outcome !== "pending").length;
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
export function OutputRunCard(props: { sessions: ProjectInfo["sessions"] }) {
  const { i18n, t } = useLingui();
  const platform = usePlatform();
  const { data: outputRun = null } = useQuery(getOutputRunQuery(platform));
  if (!outputRun) return null;
  const session = props.sessions.find((projectSession) => projectSession.id === outputRun.sessionId);
  const stepName = outputRun.exportProgress ? t(EXPORT_STEP_TEXT[outputRun.exportProgress.step]) : null;
  const sessionAndStep = [session && `${formatDay(session.date, i18n.locale)} ${session.title}`, stepName]
    .filter(Boolean)
    .join(" · ");
  const content: ReactNode = (
    <>
      <strong>
        <OutputRunTitle outputRun={outputRun} />
      </strong>
      {sessionAndStep && <span className={styles.sessionAndStep}>{sessionAndStep}</span>}
      <Progress label={t`Fortschritt der Ausgabe`} value={outputRun.doneFraction} className={styles.progressBar} />
    </>
  );
  return outputRun.sessionId ? (
    <Link
      to="/session/$sessionId/$room"
      params={{ sessionId: outputRun.sessionId, room: "output" }}
      className={styles.outputRunCard}
    >
      {content}
    </Link>
  ) : (
    <Link to="/overview" className={styles.outputRunCard}>
      {content}
    </Link>
  );
}
