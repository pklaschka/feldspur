/**
 * The check of an export folder against its checksum list (“Prüfsummen einer Ausgabe prüfen…”) in the TanStack Query cache: what
 * runs, and how the last one ended. Built like the file check (`file-check.ts`); it belongs to no session, because any
 * folder can be checked.
 */
import { queryOptions, type QueryClient } from "@tanstack/react-query";
import type { FolderCheck } from "../../../shared/api/index.ts";
import type { Platform } from "../platform.ts";

/** How the last check of an export folder ended, as far as it still has something to say. */
export type ExportFolderCheckOutcome =
  /** Every file of the checksum list was read; the answer says which ones differ. */
  | { outcomeKind: "checked"; folderCheck: FolderCheck }
  /** The check failed as a whole, for example because the folder has no checksum list. */
  | { outcomeKind: "failed"; error: unknown };

const RUN_KEY = ["exportFolderCheck", "run"] as const;
const OUTCOME_KEY = ["exportFolderCheck", "outcome"] as const;

/** Key for the mutations that start a check: one that was just asked for counts as running (`isMutating`). */
export const EXPORT_FOLDER_CHECK_MUTATION_KEY = ["exportFolderCheck", "start"] as const;

/** The check of an export folder that runs; `null` while none runs. Asked once, then kept in step. */
export function getExportFolderCheckRunQuery(platform: Platform) {
  return queryOptions({ queryKey: RUN_KEY, queryFn: () => platform.getExportFolderCheckRun(), staleTime: Infinity });
}

/**
 * Listens to what the main process says about the running check and puts it into the cache. Called once for the app
 * (`PlatformProvider`).
 *
 * @returns Stops listening.
 */
export function followExportFolderCheckRun(platform: Platform, client: QueryClient): () => void {
  return platform.onExportFolderCheckRun((exportFolderCheckRun) => client.setQueryData(RUN_KEY, exportFolderCheckRun));
}

/** How the last check of an export folder ended; `null` when there is nothing left to say. Only lives in the cache. */
export function getExportFolderCheckOutcomeQuery() {
  return queryOptions({
    queryKey: OUTCOME_KEY,
    queryFn: (): ExportFolderCheckOutcome | null => null,
    initialData: null as ExportFolderCheckOutcome | null,
    staleTime: Infinity,
  });
}

/** Puts in how a check ended; `null` when a new one starts or the dialog about the last one was closed. */
export function setExportFolderCheckOutcome(client: QueryClient, outcome: ExportFolderCheckOutcome | null): void {
  client.setQueryData(OUTCOME_KEY, outcome);
}
