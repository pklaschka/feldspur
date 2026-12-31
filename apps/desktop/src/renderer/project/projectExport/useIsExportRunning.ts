import { useIsMutating, useQuery } from "@tanstack/react-query";
import { EXPORT_RUN_MUTATION_KEY, getExportRunQuery, usePlatform } from "../../platform/index.ts";

/** Whether an export runs, of a session or of all, or was just asked for: then no other can start. */
export function useIsExportRunning(): boolean {
  const { data: exportRun } = useQuery(getExportRunQuery(usePlatform()));
  const startingCount = useIsMutating({ mutationKey: EXPORT_RUN_MUTATION_KEY });
  return Boolean(exportRun) || startingCount > 0;
}
