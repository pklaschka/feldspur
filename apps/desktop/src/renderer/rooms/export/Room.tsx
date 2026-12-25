/**
 * Room “Ausgabe” (export): the folder a session is written into. At the top the bar “Ausgabeordner”, below it two
 * columns: on the left the sheet with the list of files and the video settings, on the right the card that says how
 * the export stands (never exported, stale, running, finished, failed …) with the links below it. This file fetches
 * the data, chooses the state (`exportRoomState.ts`) and puts the parts together; `ExportRoomContent.tsx` draws them.
 */
import { Trans } from "@lingui/react/macro";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useId } from "react";
import { ErrorNote } from "../../errors/index.ts";
import { getSessionExportOverviewQuery, getSessionViewQuery, usePlatform } from "../../platform/index.ts";
import { MessagePage } from "../../ui/index.ts";
import { ExportRoomContent } from "./ExportRoomContent.tsx";
import styles from "./Room.module.css";

/** What the frame hands to the room besides the session: the open work items, and the way to the list “Offen”. */
export interface ExportRoomProps {
  sessionId: string;
  /** How many work items are open per room of the session, by the room's id; the room reads `timeline`. */
  openWorkCountByRoomId?: Readonly<Record<string, number>>;
  /** Opens the list “Offen” in the header. */
  onShowOpenWork?: () => void;
}

/** The placeholder while the room asks what it shows of the session: the two columns as muted surfaces. */
function ExportRoomSkeleton() {
  return (
    <div className={styles.skeleton}>
      <p role="status" data-visually-hidden>
        <Trans comment="Room “Ausgabe”, read out only, while the room asks what lies in the export folder">
          Die Ausgabe wird geladen.
        </Trans>
      </p>
      <div className={styles.skeletonSheet} />
      <div className={styles.skeletonCard} />
    </div>
  );
}

/**
 * The room “Ausgabe” of a session. While it asks what it shows, a placeholder stands in the columns' place; if that
 * fails, the error. The last answer stays while the room asks again (after every change of the session or the
 * defaults, and each time it opens, since the folder changes without Feldspur). Reads the session's view itself; the
 * route has loaded it.
 */
export function ExportRoom(props: ExportRoomProps) {
  const platform = usePlatform();
  const { sessionId } = props;
  const { data: sessionView } = useSuspenseQuery(getSessionViewQuery(platform, sessionId));
  const overviewQuery = useQuery(getSessionExportOverviewQuery(platform, sessionId));
  const headingId = useId();
  if (!overviewQuery.data)
    return overviewQuery.error ? (
      <MessagePage>
        <ErrorNote error={overviewQuery.error} />
      </MessagePage>
    ) : (
      <ExportRoomSkeleton />
    );
  return (
    <section className={styles.room} aria-labelledby={headingId}>
      <ExportRoomContent
        sessionView={sessionView}
        sessionExportOverview={overviewQuery.data}
        headingId={headingId}
        timelineOpenWorkCount={props.openWorkCountByRoomId?.timeline ?? 0}
        onShowOpenWork={props.onShowOpenWork ?? (() => {})}
      />
    </section>
  );
}
