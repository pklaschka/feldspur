import { useLingui } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import type { SessionView } from "../../shared/api.ts";
import {
  countOpenTasks,
  getExportStatusQuery,
  getSessionViewQuery,
  usePlatform,
  type OpenTaskGroup,
} from "../platform/index.ts";
import { ROOMS, type RoomEntry } from "./rooms.ts";

/** The list “Offen” of a session: the rooms' groups in the order of the rooms, and how much they stand for. */
export interface OpenTasksOfSession {
  sessionView: SessionView;
  /** The groups of all rooms, room by room in the order of the header; rooms with nothing open have none. */
  groups: OpenTaskGroup[];
  /** What the groups stand for together (`countOpenTasks`): the number on “10 offen”. */
  openCount: number;
}

/**
 * Puts the list “Offen” of a session together: asks every room for its open tasks (`RoomEntry.getOpenTaskGroups`) with the
 * session's view and the state of its last export. Reads the view from the cache without waiting for it (the room
 * loads it); until it is there, `null`. The export's state follows when it arrives; until then the room “Ausgabe”
 * reports nothing.
 */
export function useOpenTasks(sessionId: string): OpenTasksOfSession | null {
  const { i18n } = useLingui();
  const platform = usePlatform();
  const { data: sessionView } = useQuery(getSessionViewQuery(platform, sessionId));
  const { data: exportStatus } = useQuery({
    ...getExportStatusQuery(platform, sessionId),
    enabled: sessionView !== undefined,
  });
  if (!sessionView) return null;
  const rooms: readonly RoomEntry[] = ROOMS;
  const context = { locale: i18n.locale, i18n, exportStatus };
  const groups = rooms.flatMap((room) => room.getOpenTaskGroups?.(sessionView, context) ?? []);
  return { sessionView, groups, openCount: countOpenTasks(groups) };
}
