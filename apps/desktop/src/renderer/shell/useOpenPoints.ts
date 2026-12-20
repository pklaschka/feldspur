import { useLingui } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import type { SessionView } from "../../shared/api.ts";
import {
  countOpenPoints,
  getExportStatusQuery,
  getSessionViewQuery,
  usePlatform,
  type OpenPointGroup,
} from "../platform/index.ts";
import { ROOMS, type RoomEntry } from "./rooms.ts";

/** The list “Offen” of a session: the rooms' groups in the order of the rooms, and how much they stand for. */
export interface OpenPointsOfSession {
  sessionView: SessionView;
  /** The groups of all rooms, room by room in the order of the header; rooms with nothing open have none. */
  groups: OpenPointGroup[];
  /** What the groups stand for together (`countOpenPoints`): the number on “10 offen”. */
  openCount: number;
}

/**
 * Puts the list “Offen” of a session together: asks every room for its points (`RoomEntry.getOpenPoints`) with the
 * session's view and the state of its last export. Reads the view from the cache without waiting for it (the room
 * loads it); until it is there, `null`. The export's state follows when it arrives; until then the room “Ausgabe”
 * reports nothing.
 */
export function useOpenPoints(sessionId: string): OpenPointsOfSession | null {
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
  const groups = rooms.flatMap((room) => room.getOpenPoints?.(sessionView, context) ?? []);
  return { sessionView, groups, openCount: countOpenPoints(groups) };
}
