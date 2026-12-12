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
import { useCommand, useCommandInfo } from "../commands/index.ts";
import { APP_NAME, formatDate } from "../i18n/index.ts";
import { getCitationQuery, usePlatform } from "../platform/index.ts";
import { SESSION_COMMANDS, SessionMenu } from "../project/index.ts";
import { CollectingCard } from "../rooms/material/index.ts";
import { Caption, toCssVars, Icon } from "../ui/index.ts";
import { NAV_COMMANDS } from "./commands.ts";
import { ProjectMenu } from "./ProjectMenu.tsx";
import { FIRST_ROOM, findRoom } from "./rooms.ts";
import styles from "./Rail.module.css";

/**
 * The bar on the left of an open project, the same on every page: the project menu, the link to the overview, the
 * list of sessions (each with its date, name and menu) with “Neuer Einsatz…”, and at the foot a card while files are
 * being collected, the link to “Projekt und Datensatz” and the version. Switching between sessions keeps the room.
 *
 * @param props.width Width in CSS pixels; whoever lays out the frame keeps it.
 * @param props.edge The handle at the bar's right edge that resizes it; it belongs to the bar's landmark.
 * @param props.onOverview What the key for the overview does (the link itself needs no handler).
 */
export function Rail(props: { project: ProjectInfo; width: number; edge: ReactNode; onOverview: () => void }) {
  const { t } = useLingui();
  const overview = useCommandInfo(NAV_COMMANDS.overview);
  const newSessionCommand = useCommandInfo(SESSION_COMMANDS.newSession);
  useCommand(NAV_COMMANDS.overview, props.onOverview);
  return (
    <nav
      aria-label={t({ comment: "Name of the bar on the left: project, overview, sessions", message: "Projekt" })}
      className={styles.rail}
    >
      <div style={toCssVars({ width: props.width })} className={styles.bar}>
        <div className={styles.brand}>
          <img src={iconUrl} alt="" />
          {APP_NAME}
        </div>
        <ProjectMenu project={props.project} />
        <Link to="/overview" className={styles.entry} aria-keyshortcuts={overview.ariaKeys}>
          <Icon name="calendar" />
          {overview.label}
        </Link>
        <Caption as="h2" className={styles.caption}>
          <Trans comment="Caption above the list of sessions in the bar on the left">Einsätze</Trans>
        </Caption>
        <SessionList sessions={props.project.sessions} />
        <button type="button" className={styles.entry} onClick={newSessionCommand.run}>
          <Icon name="plus" />
          {newSessionCommand.label}
        </button>
        <div className={styles.foot}>
          <CollectingCard sessions={props.project.sessions} />
          <Link to="/project" className={styles.entry}>
            <Icon name="settings" />
            <Trans comment="Entry at the foot of the bar: settings of the project and details of the dataset">
              Projekt und Datensatz
            </Trans>
          </Link>
          <Version />
        </div>
      </div>
      {props.edge}
    </nav>
  );
}

/** The sessions of the project, oldest first as the project lists them; the list scrolls when there are many. */
function SessionList(props: { sessions: ProjectInfo["sessions"] }) {
  const { i18n } = useLingui();
  const openParams = useParams({ strict: false });
  // Switching the session keeps the room: whoever compares clocks across days stays at the clocks.
  const room = openParams.room && findRoom(openParams.room) ? openParams.room : FIRST_ROOM;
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
            to="/session/$sessionId/$room"
            params={{ sessionId: session.id, room }}
            aria-current={openParams.sessionId === session.id ? "page" : undefined}
            className={styles.entry}
          >
            <span className={styles.session}>
              <span className={styles.date}>{formatDate(session.date, i18n.locale)}</span>
              <span>{session.title}</span>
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

/** Name and version of the app at the very foot; appears once the main process has answered. */
function Version(): ReactNode {
  const platform = usePlatform();
  const { data } = useQuery(getCitationQuery(platform));
  if (!data) return null;
  return (
    <p className={styles.version}>
      {APP_NAME} {data.version}
    </p>
  );
}
