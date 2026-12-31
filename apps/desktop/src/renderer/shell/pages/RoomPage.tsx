/**
 * The page at `/session/<session>/<room>` (and at `/session/<session>/timeline/<task>`): the room the address names,
 * inside the session's page. An unknown room and an error inside a room leave bar and header standing; the message
 * appears where the room would otherwise be.
 */
import { useParams } from "@tanstack/react-router";
import { runCommand } from "../../commands/index.ts";
import { ErrorNote } from "../../errors/index.ts";
import { SessionOpenWorkProvider } from "../../platform/index.ts";
import { MessagePage } from "../../ui/index.ts";
import { NAV_COMMANDS } from "../commands.ts";
import { findRoom } from "../rooms.ts";
import { useOpenWork } from "../openWork/useOpenWork.ts";
import { useOpenRoomId } from "../useOpenRoomId.ts";
import { useSeekToJumpTarget } from "../search/useSeekToJumpTarget.ts";
import { NotFound } from "./NotFound.tsx";

/**
 * The room the address names, or the message that there is no such room. A jump target in the address
 * (`?source=…&at=…`, `?plainDateTimeMs=…`, `?episode=…`) moves the shared playback there. Provides what is open in the
 * session's rooms (`SessionOpenWorkProvider`).
 */
export function RoomPage() {
  const sessionId = useParams({ strict: false }).sessionId ?? "";
  const Component = findRoom(useOpenRoomId() ?? "")?.Component;
  useSeekToJumpTarget(sessionId, Component !== undefined);
  const openCountByRoomId = useOpenWork(sessionId)?.openCountByRoomId ?? {};
  if (!Component) return <NotFound inFrame />;
  return (
    <SessionOpenWorkProvider
      value={{ openCountByRoomId, showOpenWork: () => void runCommand(NAV_COMMANDS.toggleOpenWorkSheet) }}
    >
      <Component sessionId={sessionId} />
    </SessionOpenWorkProvider>
  );
}

/** An error inside a room, shown in the room's place. */
export function RoomFailed(props: { error: unknown }) {
  return (
    <MessagePage>
      <ErrorNote error={props.error} />
    </MessagePage>
  );
}
