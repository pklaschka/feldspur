/**
 * The check of an output folder against its checksum list (“Prüfsummen prüfen…”) in the TanStack Query cache: what
 * runs, and how the last one ended. Built like the file check (`file-check.ts`); it belongs to no session, because any
 * folder can be checked.
 */
import { queryOptions, type QueryClient } from "@tanstack/react-query";
import type { FolderCheck } from "../../shared/api.ts";
import type { Platform } from "./platform.ts";

/** How the last check of an output folder ended, as far as it still has something to say. */
export type OutputFolderCheckOutcome =
  /** Every file of the checksum list was read; the answer says which ones differ. */
  | { kind: "checked"; folderCheck: FolderCheck }
  /** The check failed as a whole, for example because the folder has no checksum list. */
  | { kind: "failed"; error: unknown };

const RUN_KEY = ["outputFolderCheck", "run"] as const;
const OUTCOME_KEY = ["outputFolderCheck", "outcome"] as const;

/** Key for the mutations that start a check: one that was just asked for counts as running (`isMutating`). */
export const OUTPUT_FOLDER_CHECK_MUTATION_KEY = ["outputFolderCheck", "start"] as const;

/** The check of an output folder that runs; `null` while none runs. Asked once, then kept in step. */
export function getOutputFolderCheckRunQuery(platform: Platform) {
  return queryOptions({ queryKey: RUN_KEY, queryFn: () => platform.getOutputFolderCheckRun(), staleTime: Infinity });
}

/**
 * Listens to what the main process says about the running check and puts it into the cache. Called once for the app
 * (`PlatformProvider`).
 *
 * @returns Stops listening.
 */
export function followOutputFolderCheckRun(platform: Platform, client: QueryClient): () => void {
  return platform.onOutputFolderCheckRun((outputFolderCheckRun) => client.setQueryData(RUN_KEY, outputFolderCheckRun));
}

/** How the last check of an output folder ended; `null` when there is nothing left to say. Only lives in the cache. */
export function getOutputFolderCheckOutcomeQuery() {
  return queryOptions({
    queryKey: OUTCOME_KEY,
    queryFn: (): OutputFolderCheckOutcome | null => null,
    initialData: null as OutputFolderCheckOutcome | null,
    staleTime: Infinity,
  });
}

/** Puts in how a check ended; `null` when a new one starts or the dialog about the last one was closed. */
export function setOutputFolderCheckOutcome(client: QueryClient, outcome: OutputFolderCheckOutcome | null): void {
  client.setQueryData(OUTCOME_KEY, outcome);
}
