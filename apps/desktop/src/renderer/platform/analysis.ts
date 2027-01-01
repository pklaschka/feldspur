/**
 * The audio analysis in the TanStack Query cache: the run, and what went wrong in the last one on a session. Both are
 * kept outside any component, so progress and “Abbrechen” are still there after a switch of room.
 *
 * The run belongs to the main process, like the collecting run (`collecting.ts`): it says the state in full whenever
 * it changes, `followAnalysisRun` puts each report into the cache for the whole app, and components read the cache.
 * Nothing in the UI makes that state up. What went wrong is the main process's answer to whoever asked; the asking
 * mutation puts it in with `setAnalysisError`, as it does with the session's new view.
 */
import { queryOptions, type QueryClient } from "@tanstack/react-query";
import type { AnalysisRun } from "../../shared/api/index.ts";
import type { Platform } from "./platform.ts";
import { SESSION_KEY } from "./queries.ts";

const RUN_KEY = ["analysis", "run"] as const;

/** The audio analysis that runs; `null` while none runs. Asked once, then kept in step by `followAnalysisRun`. */
export function getAnalysisRunQuery(platform: Platform) {
  return queryOptions({
    queryKey: RUN_KEY,
    queryFn: (): Promise<AnalysisRun | null> => platform.getAnalysisRun(),
    staleTime: Infinity,
  });
}

/**
 * Listens to what the main process says about the running audio analysis and puts it into the cache, whichever part
 * of the app started it and whether that part is still on screen. Called once for the app (`PlatformProvider`).
 *
 * @returns Stops listening.
 */
export function followAnalysisRun(platform: Platform, client: QueryClient): () => void {
  return platform.onAnalysisRun((run) => client.setQueryData(RUN_KEY, run));
}

/**
 * What went wrong in the session's last audio analysis: the error of a run that failed, or the one that names the
 * audio tracks a finished run could not analyse; `null` when there is nothing left to say.
 */
export function getAnalysisErrorQuery(sessionId: string) {
  return queryOptions({
    queryKey: getErrorKey(sessionId),
    queryFn: (): unknown => null,
    initialData: null as unknown,
  });
}

/**
 * Puts in what went wrong in a session's audio analysis, as the main process answered it; `null` when a new one
 * starts or the note about the last one was read.
 */
export function setAnalysisError(client: QueryClient, sessionId: string, error: unknown): void {
  client.setQueryData(getErrorKey(sessionId), error);
}

function getErrorKey(sessionId: string) {
  return [SESSION_KEY, sessionId, "analysis", "error"] as const;
}
