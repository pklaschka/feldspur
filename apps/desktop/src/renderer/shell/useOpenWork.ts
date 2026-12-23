import type { I18n } from "@lingui/core";
import { useLingui } from "@lingui/react/macro";
import { useQueries, useQuery } from "@tanstack/react-query";
import type { ExportStatus, SessionView } from "../../shared/api.ts";
import {
  countOpenWork,
  getExportStatusQuery,
  getSessionViewQuery,
  usePlatform,
  type OpenWorkGroup,
} from "../platform/index.ts";
import { ROOMS, type RoomEntry } from "./rooms.ts";

/** The list “Offen” of a session: the rooms' groups in the order of the rooms, and how much they stand for. */
export interface OpenWorkOfSession {
  sessionView: SessionView;
  /** The groups of all rooms, room by room in the order of the header; rooms with nothing open have none. */
  groups: OpenWorkGroup[];
  /** What the groups stand for together (`countOpenWork`): the number on “10 offen”. */
  openCount: number;
}

/** Asks every room for what is still open in the session (`RoomEntry.getOpenWorkGroups`), in the order of the rooms. */
function getOpenWorkGroups(
  sessionView: SessionView,
  exportStatus: ExportStatus | null | undefined,
  i18n: I18n,
): OpenWorkGroup[] {
  const rooms: readonly RoomEntry[] = ROOMS;
  const context = { locale: i18n.locale, i18n, exportStatus };
  return rooms.flatMap((room) => room.getOpenWorkGroups?.(sessionView, context) ?? []);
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
  const groups = getOpenWorkGroups(sessionView, exportStatus, i18n);
  return { sessionView, groups, openCount: countOpenWork(groups) };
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
      return [[sessionId, countOpenWork(getOpenWorkGroups(sessionView, exportStatusResult?.data, i18n))]];
    }),
  );
}
