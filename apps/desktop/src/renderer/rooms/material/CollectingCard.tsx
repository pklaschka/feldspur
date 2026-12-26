import { Trans, useLingui } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import type { ProjectInfo } from "../../../shared/api.ts";
import { formatDate } from "../../i18n/index.ts";
import { Progress } from "../../ui/index.ts";
import { getReadingFraction, useCollect } from "./collect.ts";
import styles from "./CollectingCard.module.css";

/**
 * The collecting run as a small card for the bar on the left, visible in every room and on every page: that
 * Feldspur is collecting, into which session, how many files are read, and a bar. The card is a link to that
 * session's room “Material”, where the collecting run can be cancelled. Draws nothing while nothing is being collected.
 *
 * @param props.sessions The project's sessions, for the name of the one being collected into.
 */
export function CollectingCard(props: { sessions: ProjectInfo["sessions"] }) {
  const { i18n, t } = useLingui();
  const { collectingRun } = useCollect();
  if (!collectingRun) return null;
  const session = props.sessions.find((projectSession) => projectSession.id === collectingRun.sessionId);
  const { progress } = collectingRun;
  const [readCount, fileCount] = [progress?.done ?? 0, progress?.total ?? 0];
  return (
    <Link
      to="/session/$sessionId/$room"
      params={{ sessionId: collectingRun.sessionId, room: "material" }}
      className={styles.collectingCard}
    >
      <strong>
        <Trans comment="Title of the small card in the bar on the left while files are being collected">
          Einsammeln läuft
        </Trans>
      </strong>
      <span className={styles.sessionAndCount}>
        {session && (
          // plain: one line of the card, which is a link as a whole; this only cuts a long name off
          <span className={styles.session}>
            <time dateTime={session.date}>{formatDate(session.date, i18n.locale)}</time> {session.title}
          </span>
        )}
        {progress?.phase === "reading" && (
          <small className={styles.readCount}>
            <Trans comment="On the card in the bar while collecting; {readCount}, {fileCount}: counts of files">
              {readCount} von {fileCount} Dateien
            </Trans>
          </small>
        )}
      </span>
      <Progress label={t`Einsammeln`} value={getReadingFraction(progress)} className={styles.progressBar} />
    </Link>
  );
}
