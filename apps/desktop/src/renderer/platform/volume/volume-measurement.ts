/**
 * How far “Alle Dateien messen” has come, in the TanStack Query cache per session: the main process says it before
 * each file, `followVolumeLevelsMeasurement` puts it in, and the sidebar reads it (`getVolumeLevelsMeasurementQuery`).
 * It lies outside any component, so a sidebar opened again while it measures still shows how far it is.
 */
import { queryOptions, type QueryClient } from "@tanstack/react-query";
import type { VolumeLevelsMeasurement } from "../../../shared/api/index.ts";
import type { Platform } from "../platform.ts";
import { SESSION_KEY } from "../queries.ts";

/** The last report of “Alle Dateien messen” on a session; `null` until the first one of a run. */
export function getVolumeLevelsMeasurementQuery(sessionId: string) {
  return queryOptions({
    queryKey: getMeasurementKey(sessionId),
    queryFn: (): VolumeLevelsMeasurement | null => null,
    initialData: null as VolumeLevelsMeasurement | null,
    staleTime: Infinity,
  });
}

/**
 * Forgets the last report on a session, so a new run does not start with the numbers of the one before.
 */
export function resetVolumeLevelsMeasurement(client: QueryClient, sessionId: string): void {
  client.setQueryData(getMeasurementKey(sessionId), null);
}

/**
 * Listens to what the main process says about “Alle Dateien messen” and puts it into the cache. Called once for the
 * app (`PlatformProvider`).
 *
 * @returns Stops listening.
 */
export function followVolumeLevelsMeasurement(platform: Platform, client: QueryClient): () => void {
  return platform.onVolumeLevelsMeasurement((measurement) =>
    client.setQueryData(getMeasurementKey(measurement.sessionId), measurement),
  );
}

function getMeasurementKey(sessionId: string) {
  return [SESSION_KEY, sessionId, "volumeLevels", "measurement"] as const;
}
