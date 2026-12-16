/**
 * Overview of the project: the level above the sessions. The field calendar puts all sessions on one clock axis, the
 * key figures below it count what went in and what comes out, as tables for a methods section. Feldspur only counts
 * and measures here; colour marks states (output stale, clock not synced), never amounts.
 *
 * A project without sessions shows the form for the first one instead (`FirstSession`). The numbers are counted by
 * the main process every time the overview opens (`getProjectOverview`).
 */
import { Trans } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { ErrorNote } from "../errors/index.ts";
import { getProjectOverviewQuery, usePlatform } from "../platform/index.ts";
import { CommandButton } from "../ui/index.ts";
import { SESSION_COMMANDS } from "./commands.ts";
import { FieldCalendar } from "./FieldCalendar.tsx";
import { Metrics } from "./Metrics.tsx";
import { FirstSession, type RoomOutlook } from "./FirstSession.tsx";
import { useProject } from "./useProject.ts";
import styles from "./Overview.module.css";

/**
 * The overview of the open project, the page at `/overview`: the field calendar with all sessions on one clock axis
 * and, below it, the key figures for a methods section. A project that has no session yet shows the form for the
 * first one instead, with an outlook on the rooms that follow. Reads the open project and its counted numbers itself.
 *
 * @param props.rooms The rooms of a session in their order; an empty project shows them as an outlook.
 */
export function Overview(props: { rooms: readonly RoomOutlook[] }) {
  const platform = usePlatform();
  const navigate = useNavigate();
  const { project } = useProject();
  const overviewQuery = useQuery({ ...getProjectOverviewQuery(platform), enabled: Boolean(project?.sessions.length) });
  // Sessions without a tick (ids): they do not count in key figures and graphic. Not remembered.
  const [skippedSessionIds, setSkippedSessionIds] = useState<ReadonlySet<string>>(new Set());
  if (!project) return null;
  if (!project.sessions.length) return <FirstSession rooms={props.rooms} />;
  if (overviewQuery.error) {
    return (
      <div className={styles.error}>
        <ErrorNote error={overviewQuery.error} />
      </div>
    );
  }
  if (!overviewQuery.data) {
    return (
      <p role="status" className={styles.countingStatus}>
        <Trans comment="Overview: shown while the main process counts the sessions' key figures">
          Die Einsätze werden gezählt …
        </Trans>
      </p>
    );
  }
  const sessions = overviewQuery.data.sessions.toSorted((a, b) => a.date.localeCompare(b.date));
  return (
    <div className={styles.overview}>
      <FieldCalendar
        sessions={sessions}
        skippedSessionIds={skippedSessionIds}
        onChosenChange={(sessionId, isChosen) => {
          const changedSkippedSessionIds = new Set(skippedSessionIds);
          if (isChosen) changedSkippedSessionIds.delete(sessionId);
          else changedSkippedSessionIds.add(sessionId);
          setSkippedSessionIds(changedSkippedSessionIds);
        }}
        onOpenAt={(sessionId, plainDateTimeMs) =>
          void navigate({
            to: "/session/$sessionId/$room",
            params: { sessionId, room: "timeline" },
            search: plainDateTimeMs === undefined ? {} : { plainDateTimeMs: Math.round(plainDateTimeMs) },
          })
        }
      />
      <div>
        <CommandButton size="sm" icon="plus" command={SESSION_COMMANDS.newSession} />
      </div>
      <Metrics
        sessionCount={sessions.length}
        chosenSessions={sessions.filter((session) => !skippedSessionIds.has(session.sessionId))}
        citationInfo={overviewQuery.data.citation}
      />
    </div>
  );
}
