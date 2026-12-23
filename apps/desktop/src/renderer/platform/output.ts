/**
 * What the rooms and pages of the export show while none runs, in the TanStack Query cache: the last export compared
 * with the session, everything the room “Ausgabe” shows of a session, what “Alle Einsätze ausgeben” shows before it
 * starts, and the place looked at last. The running export is in `outputRun.ts`, the defaults in `exportDefaults.ts`.
 */
import { queryOptions, type QueryClient } from "@tanstack/react-query";
import type { Platform } from "./platform.ts";
import { getExportComparisonKey, OVERVIEW_KEY, SESSION_KEY } from "./queries.ts";

/**
 * The session's last export compared with the session and the project's defaults as they are now (`getExportStatus`);
 * `null` if it was never exported. Every new view of the session (`setSessionView`) marks it as out of date, since any
 * change can make the export stale.
 */
export function getExportStatusQuery(platform: Platform, sessionId: string) {
  return queryOptions({
    queryKey: [...getExportComparisonKey(sessionId), "status"],
    queryFn: () => platform.getExportStatus(sessionId),
  });
}

/**
 * Everything the room “Ausgabe” shows of a session while no export of it runs. Marked as out of date like
 * `getExportStatusQuery`; it also says what lies in the output folder, which changes without Feldspur, so whoever
 * shows it asks anew each time (`staleTime: 0`) and meanwhile shows the last answer.
 */
export function getSessionOutputOverviewQuery(platform: Platform, sessionId: string) {
  return queryOptions({
    queryKey: [...getExportComparisonKey(sessionId), "overview"],
    queryFn: () => platform.getSessionOutputOverview(sessionId),
    staleTime: 0,
  });
}

/**
 * What the dialog “Alle Einsätze ausgeben” shows before it starts. Its key lies below that of the overview, so undo
 * and redo ask for it again; whoever shows it asks anew each time.
 */
export function getProjectOutputOverviewQuery(platform: Platform) {
  return queryOptions({
    queryKey: [...OVERVIEW_KEY, "output"],
    queryFn: () => platform.getProjectOutputOverview(),
    staleTime: 0,
  });
}

const getLastViewedKey = (sessionId: string) => [SESSION_KEY, sessionId, "lastViewedPlainDateTime"] as const;

/**
 * The place of the session looked at last in the room “Vorschau”, as a plain date and time of the field day in ms;
 * `null` while none was looked at since the project was opened. Only lives in the cache; the room “Ausgabe” cites it.
 */
export function getLastViewedPlainDateTimeMsQuery(sessionId: string) {
  return queryOptions({
    queryKey: getLastViewedKey(sessionId),
    queryFn: (): number | null => null,
    initialData: null as number | null,
    staleTime: Infinity,
  });
}

/** Remembers the place of the session looked at last. */
export function setLastViewedPlainDateTimeMs(client: QueryClient, sessionId: string, plainDateTimeMs: number): void {
  client.setQueryData(getLastViewedKey(sessionId), plainDateTimeMs);
}
