/**
 * The page at `/session/<session>/<room>`: the room the address names, inside the session's page. An unknown room and
 * an error inside a room leave bar and header standing; the message appears where the room would otherwise be.
 */
import { useParams } from "@tanstack/react-router";
import { ErrorNote } from "../../errors/index.ts";
import { MessagePage } from "../../ui/index.ts";
import { findRoom } from "../rooms.ts";
import { NotFound } from "./NotFound.tsx";

/** The room the address names, or the message that there is no such room. */
export function RoomPage() {
  const { sessionId = "", room = "" } = useParams({ strict: false });
  const Component = findRoom(room)?.Component;
  return Component ? <Component sessionId={sessionId} /> : <NotFound inFrame />;
}

/** An error inside a room, shown in the room's place. */
export function RoomFailed(props: { error: unknown }) {
  return (
    <MessagePage>
      <ErrorNote error={props.error} />
    </MessagePage>
  );
}
