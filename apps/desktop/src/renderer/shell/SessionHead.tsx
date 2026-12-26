/**
 * Header of a session (DESIGN.md, “Kopf”): date, title and place, below them the five rooms as tabs and the button
 * that leads on to the next room. The tabs are links, not an ARIA tab list: each room is a place with its own address
 * (Modern Web Guidance, “tabs”: no tab pattern for navigation).
 */
import { useLingui } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useId } from "react";
import type { ProjectSession } from "../../shared/api.ts";
import { useCommand, useCommandInfo, type Command } from "../commands/index.ts";
import { formatDate } from "../i18n/index.ts";
import { getSessionViewQuery, usePlatform } from "../platform/index.ts";
import { SESSION_COMMANDS, SessionName, useSessionActions } from "../project/index.ts";
import { Button, CommandButton, Kbd, Tooltip, getTooltipProps } from "../ui/index.ts";
import { ROOM_COMMANDS } from "./commands.ts";
import { leaveFocusedField } from "./leaveFocusedField.ts";
import { HeaderTools } from "./PageHead.tsx";
import { findRoom, findRoomAfter, getRoomAddress, ROOMS, type OnwardButtonText } from "./rooms.ts";
import styles from "./SessionHead.module.css";

/**
 * The header of a session's pages: the session's date, name and place with the button for its details, the tools that
 * are the same everywhere (undo, redo, search, help), and below them the five rooms as tabs with the button that
 * leads on to the next room (“Weiter zu …”), the main button once the open room's work is done. The tabs are links,
 * because every room has its own address.
 *
 * @param props.room Id of the open room; an id that names no room marks no tab and offers no way on.
 */
export function SessionHead(props: { session: ProjectSession; room: string }) {
  const { i18n, t } = useLingui();
  const { session } = props;
  const nextRoom = findRoomAfter(props.room);
  const isOpenRoomWorkDone = useIsRoomWorkDone(session.id, props.room);
  // Right after creating, the name holds fields for name, date and place; the plain date and place wait till then.
  const isNaming = useSessionActions().newSessionId === session.id;
  return (
    <header className={styles.sessionHead}>
      <div className={styles.headerLine}>
        {/* Date, name, place and “Einsatzdaten …” stand on one baseline of text, whatever their sizes
            (Zuri, 15 Dec). */}
        <div className={styles.sessionIdentity}>
          {!isNaming && (
            <p className={styles.sessionDate}>
              <time dateTime={session.date}>{formatDate(session.date, i18n.locale)}</time>
            </p>
          )}
          <SessionName session={session} />
          {!isNaming && session.place && <p className={styles.sessionPlace}>{session.place}</p>}
          {!isNaming && (
            <CommandButton
              variant="ghost"
              size="sm"
              icon="pen"
              className={styles.detailsButton}
              command={SESSION_COMMANDS.sessionDetails}
            />
          )}
        </div>
        <HeaderTools />
      </div>
      <div className={styles.roomBar}>
        <nav
          aria-label={t({ comment: "Name of the row of tabs with the five rooms of a session", message: "Räume" })}
          className={styles.roomTabs}
        >
          {ROOMS.map((room) => (
            <RoomTab
              key={room.id}
              sessionId={session.id}
              roomId={room.id}
              command={ROOM_COMMANDS[`room.${room.id}`]!}
            />
          ))}
        </nav>
        {nextRoom?.onward && (
          <OnwardButton
            sessionId={session.id}
            roomId={nextRoom.id}
            onward={nextRoom.onward}
            isMainButton={isOpenRoomWorkDone}
          />
        )}
      </div>
    </header>
  );
}

/**
 * Whether the work of the open room is done in the session (`RoomEntry.isWorkDone`), so that the way on is the main
 * button. Reads the session's view from the cache without waiting for it: the room loads it, and until then the
 * button stays as it is.
 */
function useIsRoomWorkDone(sessionId: string, roomId: string): boolean {
  const platform = usePlatform();
  const isWorkDone = findRoom(roomId)?.isWorkDone;
  const { data: sessionView } = useQuery({
    ...getSessionViewQuery(platform, sessionId),
    enabled: isWorkDone !== undefined,
  });
  return isWorkDone !== undefined && sessionView !== undefined && isWorkDone(sessionView);
}

/**
 * The button that leads on to the next room (“Weiter zur Transkription”), with a tooltip that says what is done there
 * and the key that opens it, as in the design.
 *
 * @param props.roomId Id of the room it leads to.
 * @param props.isMainButton Whether it is the header's main button, once the open room's work is done.
 */
function OnwardButton(props: { sessionId: string; roomId: string; onward: OnwardButtonText; isMainButton: boolean }) {
  const { i18n } = useLingui();
  const navigate = useNavigate();
  const commandInfo = useCommandInfo(ROOM_COMMANDS[`room.${props.roomId}`]!);
  return (
    <Button
      className={styles.onwardButton}
      variant={props.isMainButton ? "primary" : "default"}
      iconEnd="arrow"
      aria-keyshortcuts={commandInfo.ariaKeys}
      tooltip={
        <>
          {i18n._(props.onward.tooltip)}
          {commandInfo.keys && (
            <>
              {" "}
              <Kbd keys={commandInfo.keyParts} />
            </>
          )}
        </>
      }
      onClick={() => void navigate(getRoomAddress(props.sessionId, props.roomId))}
    >
      {i18n._(props.onward.label)}
    </Button>
  );
}

/** A room's tab. Click and key go through the same command; the tooltip says what happens in the room and its key. */
function RoomTab(props: { sessionId: string; roomId: string; command: Command }) {
  const navigate = useNavigate();
  const tooltipId = useId();
  const roomLinkTarget = getRoomAddress(props.sessionId, props.roomId);
  useCommand(props.command, () => {
    const returnFocus = leaveFocusedField();
    void navigate(roomLinkTarget).then(returnFocus);
  });
  const commandInfo = useCommandInfo(props.command);
  const { i18n } = useLingui();
  const workSummary = findRoom(props.roomId)?.workSummary;
  return (
    <>
      <Link
        {...roomLinkTarget}
        {...getTooltipProps(tooltipId, true)}
        aria-keyshortcuts={commandInfo.ariaKeys}
        data-label={commandInfo.label}
        className={styles.roomTab}
      >
        <span className={styles.roomTabName}>{commandInfo.label}</span>
      </Link>
      {/* What happens in the room, and beside it the key that opens it (Zuri's test, 20.12.2026: the key alone said
          too little). */}
      <Tooltip id={tooltipId} describes>
        {workSummary && i18n._(workSummary)}
        {commandInfo.keys && <Kbd className={styles.roomTabKeys} keys={commandInfo.keyParts} />}
      </Tooltip>
    </>
  );
}
