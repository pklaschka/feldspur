/** The counted facts of a session at the end of its row in the field calendar, with what needs attention. */
import { Plural, Trans } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import type { OverviewSession } from "../../shared/api.ts";
import { Badge } from "../ui/index.ts";
import styles from "./CalendarSessionFacts.module.css";

/**
 * The facts of a session: how many sources and lines of session transcript it has, then badges for what needs attention
 * (clocks not synced, sources far from the date) and for the state of the last export, each followed by a link to the
 * room that deals with it. A session without material only says so and links to collecting. Stands in the column
 * `facts` of a row of the field calendar (`CalendarRow`).
 */
export function CalendarSessionFacts(props: { session: OverviewSession }) {
  const { session } = props;
  if (session.sources === 0) {
    return (
      <div className={styles.calendarSessionFacts}>
        <p className={styles.countedFacts}>
          <Trans>Noch kein Material</Trans>
        </p>
        <p>
          <Link {...getRoomLinkTarget(session.sessionId, "material")}>
            <Trans>Material einsammeln</Trans>
          </Link>
        </p>
      </div>
    );
  }
  const sourceCount = session.sources;
  const lineCount = session.expectedExportOutput.sessionTranscriptLineCount;
  return (
    <div className={styles.calendarSessionFacts}>
      <p className={styles.countedFacts}>
        <Plural
          comment="Field calendar, facts of a session: how many sources it has"
          value={sourceCount}
          one="# Quelle"
          other="# Quellen"
        />
        {" · "}
        <Plural
          comment="Field calendar, facts of a session: how many lines its session transcript has"
          value={lineCount}
          one="# Zeile"
          other="# Zeilen"
        />
      </p>
      <div className={styles.sessionBadges}>
        <AttentionBadges session={session} />
        <ExportStateBadge session={session} />
        {session.exported !== "current" && session.expectedExportOutput.durationMs > 0 && (
          <Link {...getRoomLinkTarget(session.sessionId, "export")}>
            <Trans>Zur Ausgabe</Trans>
          </Link>
        )}
      </div>
    </div>
  );
}

/**
 * What in a session needs a look on its time axis, as badges (clocks not synced, sources far from the date), followed
 * by the link to the time axis; nothing when all is well.
 */
function AttentionBadges(props: { session: OverviewSession }) {
  const { session } = props;
  const unsyncedCount = session.unsynced;
  const farFromDateCount = session.expectedExportOutput.farFromDate;
  if (unsyncedCount === 0 && farFromDateCount === 0) return null;
  return (
    <>
      {unsyncedCount > 0 && (
        <Badge tone="warn">
          <Plural
            comment="Field calendar, badge of a session: how many device clocks are not synced yet"
            value={unsyncedCount}
            one="# Uhr ohne Abgleich"
            other="# Uhren ohne Abgleich"
          />
        </Badge>
      )}
      {/* What lies far from the date is not in the calendar (#226); here one sees that it is missing. */}
      {farFromDateCount > 0 && (
        <Badge tone="warn">
          <Plural
            comment="Field calendar, badge of a session: how many sources lie far from the session's date"
            value={farFromDateCount}
            one="# Quelle weit vom Datum"
            other="# Quellen weit vom Datum"
          />
        </Badge>
      )}
      {/* The clocks are the first task of the time axis, and the badges are about them. */}
      <Link to="/session/$sessionId/timeline/clocks" params={{ sessionId: session.sessionId }}>
        <Trans>Zur Zeitachse</Trans>
      </Link>
    </>
  );
}

/** State of the last export as a badge: current, stale (changed since), missing from its folder, or never exported. */
function ExportStateBadge(props: { session: OverviewSession }) {
  switch (props.session.exported) {
    case "current":
      return (
        <Badge tone="good" icon="check">
          <Trans>Ausgabe aktuell</Trans>
        </Badge>
      );
    case "stale":
      return (
        <Badge tone="warn">
          <Trans>Ausgabe veraltet</Trans>
        </Badge>
      );
    case "missing":
      return (
        <Badge tone="warn">
          <Trans>Ausgabe fehlt im Ordner</Trans>
        </Badge>
      );
    case "none":
      return (
        <Badge>
          <Trans>noch nicht ausgegeben</Trans>
        </Badge>
      );
  }
}

/** Where a link to one of the session's rooms leads. */
function getRoomLinkTarget(sessionId: string, room: string) {
  return { to: "/session/$sessionId/$room", params: { sessionId, room } } as const;
}
