import type { I18n } from "@lingui/core";
import { useLingui } from "@lingui/react/macro";
import { useQueries, useQuery } from "@tanstack/react-query";
import type { ExportStatus, SessionView } from "../../../shared/api/index.ts";
import {
  countOpenWork,
  getExportStatusQuery,
  getSessionViewQuery,
  usePlatform,
  type OpenWorkGroup,
} from "../../platform/index.ts";
import { ROOMS, type RoomEntry } from "../rooms.ts";

/** The list “Offen” of a session: the rooms' groups in the order of the rooms, and how much they stand for. */
export interface OpenWorkOfSession {
  sessionView: SessionView;
  /** The groups of all rooms, room by room in the order of the header; rooms with nothing open have none. */
  groups: OpenWorkGroup[];
  /** What the groups stand for together (`countOpenWork`): the number on “10 offen”. */
  openCount: number;
  /** The same count per room, by the room's id; a room with nothing open counts 0. */
  openCountByRoomId: Readonly<Record<string, number>>;
}

/**
 * Puts the list “Offen” of a session together: asks every room for its open work items (`RoomEntry.getOpenWorkGroups`)
 * with the session's view and the state of its last export. Reads the view from the cache without waiting for it (the
 * room loads it); until it is there, `null`. The export's state follows when it arrives; until then the room “Ausgabe”
 * reports nothing.
 */
export function useOpenWork(sessionId: string): OpenWorkOfSession | null {
  const { i18n } = useLingui();
  const platform = usePlatform();
  const { data: sessionView } = useQuery(getSessionViewQuery(platform, sessionId));
  const { data: exportStatus } = useQuery({
    ...getExportStatusQuery(platform, sessionId),
    enabled: sessionView !== undefined,
  });
  if (!sessionView) return null;
  const groupsByRoom = getOpenWorkGroupsByRoom(sessionView, exportStatus, i18n);
  const groups = groupsByRoom.flatMap(([, groupsOfRoom]) => groupsOfRoom);
  const openCountByRoomId = Object.fromEntries(
    groupsByRoom.map(([roomId, groupsOfRoom]) => [roomId, countOpenWork(groupsOfRoom)]),
  );
  return { sessionView, groups, openCount: countOpenWork(groups), openCountByRoomId };
}

/**
 * How much is still open in each of the sessions, as their headers count it, for “Alle Einsätze ausgeben”.
 *
 * @param sessionIds The sessions; each has its whole view read, so ask only while the numbers are shown.
 * @param isShown Whether the numbers are shown; otherwise nothing is asked for.
 * @returns The numbers by session id; a session is missing until its view and the state of its export are read.
 */
export function useOpenWorkCounts(sessionIds: readonly string[], isShown: boolean): Readonly<Record<string, number>> {
  const { i18n } = useLingui();
  const platform = usePlatform();
  const sessionViewResults = useQueries({
    queries: sessionIds.map((sessionId) => ({ ...getSessionViewQuery(platform, sessionId), enabled: isShown })),
  });
  const exportStatusResults = useQueries({
    queries: sessionIds.map((sessionId) => ({ ...getExportStatusQuery(platform, sessionId), enabled: isShown })),
  });
  return Object.fromEntries(
    sessionIds.flatMap((sessionId, index) => {
      const sessionView = sessionViewResults[index]?.data;
      const exportStatusResult = exportStatusResults[index];
      if (!sessionView || exportStatusResult?.isPending) return [];
      const groups = getOpenWorkGroupsByRoom(sessionView, exportStatusResult?.data, i18n).flatMap(
        ([, groupsOfRoom]) => groupsOfRoom,
      );
      return [[sessionId, countOpenWork(groups)]];
    }),
  );
}

/** Asks every room for what is still open in the session (`RoomEntry.getOpenWorkGroups`): pairs of room id and groups. */
function getOpenWorkGroupsByRoom(
  sessionView: SessionView,
  exportStatus: ExportStatus | null | undefined,
  i18n: I18n,
): (readonly [roomId: string, OpenWorkGroup[]])[] {
  const rooms: readonly RoomEntry[] = ROOMS;
  const context = { locale: i18n.locale, i18n, exportStatus };
  return rooms.map((room) => [room.id, room.getOpenWorkGroups?.(sessionView, context) ?? []] as const);
}
