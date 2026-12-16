/**
 * Header of a session (DESIGN.md, “Kopf”): date, title and place, below them the five rooms as tabs and the button
 * that leads on to the next room. The tabs are links, not an ARIA tab list: each room is a place with its own address
 * (Modern Web Guidance, “tabs”: no tab pattern for navigation).
 */
import { useLingui } from "@lingui/react/macro";
import { Link, useNavigate } from "@tanstack/react-router";
import { useId } from "react";
import type { ProjectSession } from "../../shared/api.ts";
import { useCommand, useCommandInfo, type Command } from "../commands/index.ts";
import { formatDate } from "../i18n/index.ts";
import { SESSION_COMMANDS, SessionName, useSessionActions } from "../project/index.ts";
import { Button, CommandButton, Kbd, Tooltip, getTooltipProps } from "../ui/index.ts";
import { ROOM_COMMANDS } from "./commands.ts";
import { HeadTools } from "./PageHead.tsx";
import { findRoomAfter, ROOMS } from "./rooms.ts";
import styles from "./SessionHead.module.css";

/**
 * The header of a session's pages: the session's date, name and place with the button for its details, the tools that
 * are the same everywhere (undo, redo, search, help), and below them the five rooms as tabs with the button that
 * leads on to the next room (“Weiter zu …”). The tabs are links, because every room has its own address.
 *
 * @param props.room Id of the open room; an id that names no room marks no tab and offers no way on.
 */
export function SessionHead(props: { session: ProjectSession; room: string }) {
  const { i18n, t } = useLingui();
  const navigate = useNavigate();
  const { session } = props;
  const next = findRoomAfter(props.room);
  // Right after creating, the name holds fields for name, date and place; the plain date and place wait till then.
  const naming = useSessionActions().newSessionId === session.id;
  return (
    <header className={styles.sessionHead}>
      <div className={styles.line}>
        {/* Date, name, place and “Einsatzdaten …” stand on one baseline of text, whatever their sizes
            (Zuri, 15 Dec). */}
        <div className={styles.identity}>
          {!naming && <p className={styles.date}>{formatDate(session.date, i18n.locale)}</p>}
          <SessionName session={session} />
          {!naming && session.place && <p className={styles.place}>{session.place}</p>}
          {!naming && (
            <CommandButton
              variant="ghost"
              size="sm"
              icon="pen"
              className={styles.details}
              command={SESSION_COMMANDS.sessionDetails}
            />
          )}
        </div>
        <HeadTools />
      </div>
      <div className={styles.rooms}>
        <nav
          aria-label={t({ comment: "Name of the row of tabs with the five rooms of a session", message: "Räume" })}
          className={styles.tabs}
        >
          {ROOMS.map((room) => (
            <RoomTab key={room.id} sessionId={session.id} room={room.id} command={ROOM_COMMANDS[`room.${room.id}`]!} />
          ))}
        </nav>
        {next?.onward && (
          <Button
            className={styles.onward}
            iconEnd="arrow"
            onClick={() =>
              void navigate({ to: "/session/$sessionId/$room", params: { sessionId: session.id, room: next.id } })
            }
          >
            {i18n._(next.onward)}
          </Button>
        )}
      </div>
    </header>
  );
}

/** A room's tab. Click and key go through the same command; the key appears as a tooltip. */
function RoomTab(props: { sessionId: string; room: string; command: Command }) {
  const navigate = useNavigate();
  const tooltipId = useId();
  const target = { to: "/session/$sessionId/$room", params: { sessionId: props.sessionId, room: props.room } } as const;
  useCommand(props.command, () => void navigate(target));
  const info = useCommandInfo(props.command);
  return (
    <>
      <Link
        {...target}
        {...(info.keys ? getTooltipProps(tooltipId) : undefined)}
        aria-keyshortcuts={info.ariaKeys}
        data-label={info.label}
        className={styles.tab}
      >
        <span>{info.label}</span>
      </Link>
      {info.keys && (
        <Tooltip id={tooltipId}>
          <Kbd>{info.keys}</Kbd>
        </Tooltip>
      )}
    </>
  );
}
