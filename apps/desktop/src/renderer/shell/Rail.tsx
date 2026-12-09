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
import { citationQuery, usePlatform } from "../platform/index.ts";
import { SESSION_COMMANDS, SessionMenu } from "../project/index.ts";
import { Icon } from "../ui/index.ts";
import { NAV_COMMANDS } from "./commands.ts";
import { ProjectMenu } from "./ProjectMenu.tsx";
import { roomById } from "./rooms.ts";

const LINK =
  "mx-2 my-px flex items-center gap-2 rounded-[7px] px-3 py-1.5 text-rail-ink " +
  "transition-colors duration-(--motion-fast) ease-(--ease-out) hover:bg-rail-hover " +
  "aria-[current=page]:bg-rail-active aria-[current=page]:font-semibold";

const CAPTION = "px-5 pt-4 pb-1.5 font-sans text-xs font-semibold tracking-[0.06em] text-rail-muted uppercase";

/**
 * The bar on the left of an open project, the same on every page: the project menu, the link to the overview, the
 * list of sessions (each with its date, name and menu) with “Neuer Einsatz…”, and at the foot the link to “Projekt
 * und Datensatz” and the version. Switching between sessions keeps the room.
 *
 * @param props.width Width in CSS pixels; whoever lays out the frame keeps it.
 * @param props.edge The handle at the bar's right edge that resizes it; it belongs to the bar's landmark.
 * @param props.onOverview What the key for the overview does (the link itself needs no handler).
 */
export function Rail(props: { project: ProjectInfo; width: number; edge: ReactNode; onOverview: () => void }) {
  const { t } = useLingui();
  const overview = useCommandInfo(NAV_COMMANDS.overview);
  const add = useCommandInfo(SESSION_COMMANDS.newSession);
  useCommand(NAV_COMMANDS.overview, props.onOverview);
  return (
    <nav
      aria-label={t({ comment: "Name of the bar on the left: project, overview, sessions", message: "Projekt" })}
      className="shell-rail flex min-h-0 flex-none"
    >
      <div style={{ width: props.width }} className="flex min-h-0 flex-none flex-col bg-rail text-rail-ink">
        <div className="flex items-center gap-[9px] px-4 pt-4 pb-3 font-serif text-lg font-semibold">
          <img src={iconUrl} alt="" className="size-6" />
          {APP_NAME}
        </div>
        <ProjectMenu project={props.project} />
        <Link to="/overview" className={LINK} aria-keyshortcuts={overview.ariaKeys}>
          <Icon name="calendar" />
          {overview.label}
        </Link>
        <h2 className={CAPTION}>
          <Trans comment="Caption above the list of sessions in the bar on the left">Einsätze</Trans>
        </h2>
        <SessionList sessions={props.project.sessions} />
        <button type="button" className={`${LINK} text-start text-rail-muted`} onClick={add.run}>
          <Icon name="plus" />
          {add.label}
        </button>
        <div className="mt-auto border-t border-rail-muted/25 pt-2 pb-2.5">
          <Link to="/project" className={LINK}>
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
  const open = useParams({ strict: false });
  // Switching the session keeps the room: whoever compares clocks across days stays at the clocks.
  const room = open.room && roomById(open.room) ? open.room : "material";
  if (!props.sessions.length) {
    return (
      <p className="px-5 text-[13.5px] text-rail-muted">
        <Trans>Noch kein Einsatz.</Trans>
      </p>
    );
  }
  return (
    <ul className="min-h-0 flex-initial overflow-y-auto pb-2">
      {props.sessions.map((session) => (
        <li key={session.id} className="group relative">
          <Link
            to="/session/$sessionId/$room"
            params={{ sessionId: session.id, room }}
            aria-current={open.sessionId === session.id ? "page" : undefined}
            className={`${LINK} pr-9`}
          >
            <span className="grid min-w-0 leading-tight">
              <span className="text-xs font-normal text-rail-muted">{formatDate(session.date, i18n.locale)}</span>
              <span className="truncate">{session.title}</span>
            </span>
          </Link>
          {/* Shown on the row in use (pointer, keyboard focus, open menu); always there for the keyboard. */}
          <span className="absolute inset-y-0 right-3 flex items-center">
            <SessionMenu
              session={session}
              className="border-transparent opacity-0 transition-opacity duration-(--motion-fast) ease-(--ease-out) group-focus-within:opacity-100 group-hover:opacity-100 aria-expanded:opacity-100"
            />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Name and version of the app at the very foot; appears once the main process has answered. */
function Version(): ReactNode {
  const platform = usePlatform();
  const { data } = useQuery(citationQuery(platform));
  if (!data) return null;
  return (
    <p className="px-5 pt-1.5 text-xs text-rail-muted">
      {APP_NAME} {data.version}
    </p>
  );
}
