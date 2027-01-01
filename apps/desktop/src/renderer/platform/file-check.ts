/**
 * Checking and searching originals in the TanStack Query cache: what runs, and how the last run on a session ended.
 * Both are kept outside any component, so the progress is still there after a switch of room, and the outcome is still
 * there when the room opens again.
 *
 * The run belongs to the main process, like the collecting run (`collecting.ts`): it says the state in full
 * whenever it changes, `followFileCheckRun` puts each report into the cache for the whole app, and components read the
 * cache. Nothing in the UI makes that state up. How a run ended is the main process's answer to whoever asked; the
 * asking mutation puts it in with `setFileCheckOutcome`, as it does with the session's new view.
 */
import { queryOptions, type QueryClient } from "@tanstack/react-query";
import type { FileCheckRun, OriginalsSearchResult } from "../../shared/api/index.ts";
import type { Platform } from "./platform.ts";
import { SESSION_KEY } from "./queries.ts";

/** How the last run on a session's originals ended, as far as it still has something to say. */
export type FileCheckOutcome =
  /** Every original was read again; the session's view now knows each state. */
  | { kind: "checked" }
  /** A folder was searched; what was found is already linked. */
  | { kind: "searched"; originalsSearchResult: OriginalsSearchResult }
  /** The run failed as a whole. */
  | { kind: "failed"; error: unknown };

const RUN_KEY = ["file-check", "run"] as const;

/**
 * Key for the mutations that start a check or search, wherever they are: a run that was just asked for counts as
 * running before the main process has said so (`useMutationState`, `isMutating`).
 */
export const FILE_CHECK_MUTATION_KEY = ["file-check", "start"] as const;

/** The check or search of originals that runs; `null` while none runs. Asked once, then kept in step. */
export function getFileCheckRunQuery(platform: Platform) {
  return queryOptions({
    queryKey: RUN_KEY,
    queryFn: (): Promise<FileCheckRun | null> => platform.getFileCheckRun(),
    staleTime: Infinity,
  });
}

/**
 * Listens to what the main process says about the running check or search and puts it into the cache, whichever part
 * of the app started it. Called once for the app (`PlatformProvider`).
 *
 * @returns Stops listening.
 */
export function followFileCheckRun(platform: Platform, client: QueryClient): () => void {
  return platform.onFileCheckRun((run) => client.setQueryData(RUN_KEY, run));
}

/** How the last run on the session's originals ended; `null` when there is nothing left to say. */
export function getFileCheckOutcomeQuery(sessionId: string) {
  return queryOptions({
    queryKey: getOutcomeKey(sessionId),
    queryFn: (): FileCheckOutcome | null => null,
    initialData: null,
  });
}

/**
 * Puts in how a run on a session's originals ended, as the main process answered it; `null` when a new one starts or
 * the note about the last one was read.
 */
export function setFileCheckOutcome(client: QueryClient, sessionId: string, outcome: FileCheckOutcome | null): void {
  client.setQueryData(getOutcomeKey(sessionId), outcome);
}

function getOutcomeKey(sessionId: string) {
  return [SESSION_KEY, sessionId, "file-check", "outcome"] as const;
}
