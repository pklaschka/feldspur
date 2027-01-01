/**
 * What the rooms and pages of the export show while none runs, in the TanStack Query cache: the last export compared
 * with the session, everything the room “Ausgabe” shows of a session, what “Alle Einsätze ausgeben” shows before it
 * starts, and the moment looked at last. The running export is in `exportRun.ts`, the defaults in
 * `projectExportDefaults.ts`.
 */
import { queryOptions, type QueryClient } from "@tanstack/react-query";
import type { Platform } from "../platform.ts";
import { getExportComparisonKey, OVERVIEW_KEY, SESSION_KEY } from "../queries.ts";

/**
 * The session's last export into the project's export folder, compared with the session and the project's defaults as
 * they are now (`getExportStatus`); `null` if there is none. Every new view of the session (`setSessionView`) marks it as out of date, since any
 * change can make the export stale. So can what happens in the export folder without Feldspur, hence `staleTime: 0`.
 */
export function getExportStatusQuery(platform: Platform, sessionId: string) {
  return queryOptions({
    queryKey: getExportStatusKey(sessionId),
    queryFn: () => platform.getExportStatus(sessionId),
    staleTime: 0,
  });
}

/**
 * Everything the room “Ausgabe” shows of a session while no export of it runs. Marked as out of date like
 * `getExportStatusQuery`; it also says what is in the export folder, which changes without Feldspur, so whoever shows
 * it asks again each time (`staleTime: 0`) and meanwhile shows the last answer. With it the list “Offen” asks again, so
 * that it says the same as the room.
 */
export function getSessionExportOverviewQuery(platform: Platform, sessionId: string) {
  return queryOptions({
    queryKey: [...getExportComparisonKey(sessionId), "overview"],
    queryFn: ({ client }) => {
      void client.invalidateQueries({ queryKey: getExportStatusKey(sessionId) });
      return platform.getSessionExportOverview(sessionId);
    },
    staleTime: 0,
  });
}

/**
 * What the dialog “Alle Einsätze ausgeben” shows before it starts. Its key is nested under that of the overview, so
 * undo and redo ask for it again; whoever shows it asks again each time.
 */
export function getProjectExportOverviewQuery(platform: Platform) {
  return queryOptions({
    queryKey: [...OVERVIEW_KEY, "export"],
    queryFn: () => platform.getProjectExportOverview(),
    staleTime: 0,
  });
}

/**
 * The moment of the session looked at last in the room “Vorschau”, as a plain date and time of the field day in ms;
 * `null` while none was looked at since the project was opened. Only lives in the cache; the room “Ausgabe” cites it.
 */
export function getLastViewedInPreviewPlainDateTimeMsQuery(sessionId: string) {
  return queryOptions({
    queryKey: getLastViewedInPreviewKey(sessionId),
    queryFn: (): number | null => null,
    initialData: null as number | null,
    staleTime: Infinity,
  });
}

/** Remembers the moment of the session looked at last. */
export function setLastViewedInPreviewPlainDateTimeMs(
  client: QueryClient,
  sessionId: string,
  plainDateTimeMs: number,
): void {
  client.setQueryData(getLastViewedInPreviewKey(sessionId), plainDateTimeMs);
}

function getExportStatusKey(sessionId: string) {
  return [...getExportComparisonKey(sessionId), "status"] as const;
}

function getLastViewedInPreviewKey(sessionId: string) {
  return [SESSION_KEY, sessionId, "lastViewedInPreviewPlainDateTime"] as const;
}
