/**
 * What the project exports by default (= „Vorgaben für die Ausgabe“) in the TanStack Query cache. The page
 * “Vorgaben für die Ausgabe” and the room “Ausgabe” show and change the same defaults; each has its own mutation.
 */
import { queryOptions, type QueryClient } from "@tanstack/react-query";
import type { ExportDefaults } from "../../shared/api.ts";
import type { Platform } from "./platform.ts";
import { invalidateExportComparisons, OVERVIEW_KEY } from "./queries.ts";

const DEFAULTS_KEY = [...OVERVIEW_KEY, "exportDefaults"] as const;
const BYTES_PER_HOUR_KEY = [...OVERVIEW_KEY, "montageVideoBytesPerHour"] as const;

/** The project's defaults for the export. The key lies below that of the overview, so undo and redo ask for it again. */
export function getExportDefaultsQuery(platform: Platform) {
  return queryOptions({ queryKey: DEFAULTS_KEY, queryFn: () => platform.getExportDefaults() });
}

/**
 * Inserts the defaults returned by a changing call. How every session's last export compares with them, and what
 * exporting all sessions would write, is asked for again.
 */
export function setExportDefaultsInCache(client: QueryClient, exportDefaults: ExportDefaults): void {
  client.setQueryData(DEFAULTS_KEY, exportDefaults);
  invalidateExportComparisons(client);
  void client.invalidateQueries({
    queryKey: OVERVIEW_KEY,
    predicate: ({ queryKey }) => queryKey[1] !== DEFAULTS_KEY[1],
  });
}

/**
 * How large the montage video becomes per hour with the defaults, in bytes. Asked again after every change of the
 * defaults; whoever shows it asks anew each time, because every export teaches the estimate (`staleTime: 0`).
 */
export function getMontageVideoBytesPerHourQuery(platform: Platform) {
  return queryOptions({
    queryKey: BYTES_PER_HOUR_KEY,
    queryFn: () => platform.getMontageVideoBytesPerHour(),
    staleTime: 0,
  });
}
