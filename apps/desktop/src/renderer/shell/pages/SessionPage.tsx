/**
 * The pages below `/session/<session>`: the session's header with the rooms' tabs, and in the main area the room the
 * address names. An unknown session or room and an error inside a room leave bar and header standing; the message
 * appears where the room would otherwise be.
 */
import { useLingui } from "@lingui/react/macro";
import { Outlet, useParams } from "@tanstack/react-router";
import { useEffect } from "react";
import { ErrorNote } from "../../errors/index.ts";
import { resetRoomStores } from "../../platform/index.ts";
import { useProject } from "../../project/index.ts";
import { MessagePage } from "../../ui/index.ts";
import { Page } from "../Frame.tsx";
import { PageHead } from "../PageHead.tsx";
import { roomById } from "../rooms.ts";
import { SessionHead } from "../SessionHead.tsx";
import { NotFound } from "./NotFound.tsx";

/** Header of the session the address names and, below it, the open room (the child route). */
export function SessionPage() {
  const { i18n, t } = useLingui();
  const { sessionId = "", room = "" } = useParams({ strict: false });
  const { project } = useProject();
  // Selection, open interactions and playback position belong to the session: clear them on switching and leaving.
  useEffect(() => resetRoomStores, [sessionId]);
  const session = project?.sessions.find((s) => s.id === sessionId);
  const notFound = t({
    comment: "Heading when the address names a session that does not exist",
    message: "Nicht gefunden",
  });
  if (!session) {
    return (
      <Page label={notFound} head={<PageHead title={notFound} />}>
        <NotFound inFrame />
      </Page>
    );
  }
  const open = roomById(room);
  return (
    <Page label={open ? i18n._(open.label) : notFound} head={<SessionHead session={session} room={room} />}>
      <Outlet />
    </Page>
  );
}

/** The room the address names, or the message that there is no such room. */
export function RoomPage() {
  const { sessionId = "", room = "" } = useParams({ strict: false });
  const Component = roomById(room)?.Component;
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
