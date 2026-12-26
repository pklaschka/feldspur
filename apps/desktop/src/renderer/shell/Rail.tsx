/**
 * The bar on the left (DESIGN.md, “Leiste”): which project is open, its overview, its sessions and, at the foot, the
 * project's own settings. It stays the same in every room, so it is the one fixed point of the window.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import type { ReactNode } from "react";
import iconUrl from "../../../../../packaging/icon.svg?url";
import type { ProjectInfo } from "../../shared/api.ts";
import { HELP_COMMANDS, useCommand, useCommandInfo } from "../commands/index.ts";
import { APP_NAME, formatDate } from "../i18n/index.ts";
import { getCitationQuery, usePlatform } from "../platform/index.ts";
import { SESSION_COMMANDS, SessionMenu } from "../project/index.ts";
import { CollectingCard } from "../rooms/material/index.ts";
import { ExportRunCard } from "../rooms/export/index.ts";
import { useOpenTask } from "../rooms/timeline/index.ts";
import { Caption, toCSSVars, Icon, LinkButton } from "../ui/index.ts";
import { NAV_COMMANDS } from "./commands.ts";
import { getHandbookUrl } from "./help.ts";
import { ProjectMenu } from "./ProjectMenu.tsx";
import { FIRST_ROOM, findRoom, getRoomAddress } from "./rooms.ts";
import { useOpenRoomId } from "./useOpenRoomId.ts";
import styles from "./Rail.module.css";

/**
 * The bar on the left of an open project, the same on every page: the project menu, the link to the overview, the
 * list of sessions (each with its date, name and menu) with “Neuer Einsatz”, and at the foot a card while files are
 * being collected, the link to “Projekt und Datensatz”, the handbook, the version and “Zitieren” (cite Feldspur).
 * Switching between sessions keeps the room, and in the room “Zeitachse” the task open there.
 *
 * @param props.width Width in CSS pixels; whoever lays out the frame keeps it.
 * @param props.edge The handle at the bar's right edge that resizes it; it belongs to the bar's landmark.
 * @param props.onOverview What the key for the overview does (the link itself needs no handler).
 */
export function Rail(props: { project: ProjectInfo; width: number; edge: ReactNode; onOverview: () => void }) {
  const { t } = useLingui();
  const overview = useCommandInfo(NAV_COMMANDS.overview);
  const newSessionCommandInfo = useCommandInfo(SESSION_COMMANDS.newSession);
  useCommand(NAV_COMMANDS.overview, props.onOverview);
  return (
    <nav
      aria-label={t({ comment: "Name of the bar on the left: project, overview, sessions", message: "Projekt" })}
      className={styles.rail}
    >
      <div style={toCSSVars({ width: props.width })} className={styles.bar}>
        <p className={styles.brand}>
          <img src={iconUrl} alt="" />
          {APP_NAME}
        </p>
        <ProjectMenu project={props.project} />
        <Link to="/overview" className={styles.entry} aria-keyshortcuts={overview.ariaKeys}>
          <Icon name="calendar" />
          {overview.label}
        </Link>
        <Caption as="h2" className={styles.caption}>
          <Trans comment="Caption above the list of sessions in the bar on the left">Einsätze</Trans>
        </Caption>
        <SessionList sessions={props.project.sessions} />
        <button type="button" className={styles.entry} onClick={newSessionCommandInfo.run}>
          <Icon name="plus" />
          {newSessionCommandInfo.label}
        </button>
        <footer className={styles.footer}>
          <CollectingCard sessions={props.project.sessions} />
          <ExportRunCard sessions={props.project.sessions} />
          <Link to="/project" className={styles.entry}>
            <Icon name="settings" />
            <Trans comment="Entry at the foot of the bar: settings of the project and details of the dataset">
              Projekt und Datensatz
            </Trans>
          </Link>
          <HandbookLink />
          <VersionLine />
        </footer>
      </div>
      {props.edge}
    </nav>
  );
}

/** The sessions of the project, oldest first as the project lists them; the list scrolls when there are many. */
function SessionList(props: { sessions: ProjectInfo["sessions"] }) {
  const { i18n } = useLingui();
  const openParams = useParams({ strict: false });
  // Switching the session keeps the room, and in the room “Zeitachse” the task: whoever compares clocks across days
  // stays at the clocks, whoever puts diaries in place stays at the diary.
  const openRoomId = useOpenRoomId();
  const openTimelineTaskId = useOpenTask() ?? undefined;
  const room = openRoomId && findRoom(openRoomId) ? openRoomId : FIRST_ROOM;
  if (!props.sessions.length) {
    return (
      <p className={styles.none}>
        <Trans>Noch kein Einsatz.</Trans>
      </p>
    );
  }
  return (
    <ul className={styles.sessions}>
      {props.sessions.map((session) => (
        <li key={session.id}>
          <Link
            {...getRoomAddress(session.id, room, openTimelineTaskId)}
            aria-current={openParams.sessionId === session.id ? "page" : undefined}
            className={styles.entry}
          >
            <span className={styles.session}>
              <time className={styles.date} dateTime={session.date}>
                {formatDate(session.date, i18n.locale)}
              </time>
              {/* plain: the link says what it leads to; this only cuts a long name off */}
              <span className={styles.sessionTitle}>{session.title}</span>
            </span>
          </Link>
          <span className={styles.menu}>
            <SessionMenu session={session} className={styles.more} />
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * “Handbuch”: the handbook in the system's browser, at the section of the open room, as in the help menu. A link,
 * since it leads to a page; the window opens no pages itself, so the click runs the help command.
 */
function HandbookLink() {
  const handbookCommand = useCommandInfo(HELP_COMMANDS.handbook);
  const room = useOpenRoomId();
  return (
    <a
      href={getHandbookUrl(room)}
      className={styles.entry}
      onClick={(event) => {
        event.preventDefault();
        handbookCommand.run();
      }}
    >
      <Icon name="help" />
      <Trans comment="Entry at the foot of the bar: opens the handbook (the user guide, a web page) in the browser">
        Handbuch
      </Trans>
    </a>
  );
}

/**
 * Name and version of the app at the very foot, the version once the main process has answered, and next to it
 * “Zitieren”, which opens the dialog “Feldspur zitieren” as the help menu does.
 */
function VersionLine(): ReactNode {
  const platform = usePlatform();
  const { data: citationInfo } = useQuery(getCitationQuery(platform));
  const citeCommand = useCommandInfo(HELP_COMMANDS.cite);
  const version = citationInfo?.version;
  return (
    <p className={styles.version}>
      {version && `${APP_NAME} ${version}`}
      <LinkButton className={styles.cite} onClick={citeCommand.run}>
        <Trans comment="Link at the foot of the bar, next to the version: opens the dialog that says how to cite Feldspur">
          Zitieren
        </Trans>
      </LinkButton>
    </p>
  );
}
