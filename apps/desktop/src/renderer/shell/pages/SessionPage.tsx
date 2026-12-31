/**
 * The page at `/session/<session>`: the session's header with the rooms' tabs, and below it the open room
 * (`RoomPage`). An unknown session leaves the bar standing; the message appears where the session would be.
 */
import { useLingui } from "@lingui/react/macro";
import { Outlet, useParams } from "@tanstack/react-router";
import { useEffect } from "react";
import { resetRoomStores } from "../../platform/index.ts";
import { useProject } from "../../project/index.ts";
import { AppPage } from "../frame/Frame.tsx";
import { PageHead } from "../frame/PageHead.tsx";
import { findRoom } from "../rooms.ts";
import { SessionHead } from "../frame/SessionHead.tsx";
import { useOpenRoomId } from "../useOpenRoomId.ts";
import { NotFound } from "./NotFound.tsx";

/** Header of the session the address names and, below it, the open room (the child route). */
export function SessionPage() {
  const { i18n, t } = useLingui();
  const sessionId = useParams({ strict: false }).sessionId ?? "";
  const room = useOpenRoomId() ?? "";
  const { project } = useProject();
  // Selection, open interactions and playback position belong to the session: clear them on switching and leaving.
  useEffect(() => resetRoomStores, [sessionId]);
  const session = project?.sessions.find((candidate) => candidate.id === sessionId);
  const notFound = t({
    comment: "Heading when the address names a session that does not exist",
    message: "Nicht gefunden",
  });
  if (!session) {
    return (
      <AppPage label={notFound} header={<PageHead title={notFound} />}>
        <NotFound inFrame />
      </AppPage>
    );
  }
  const openRoom = findRoom(room);
  return (
    <AppPage
      label={openRoom ? i18n._(openRoom.label) : notFound}
      header={<SessionHead session={session} room={room} />}
      doesContentFillHeight={openRoom?.doesContentFillHeight}
    >
      <Outlet />
    </AppPage>
  );
}
