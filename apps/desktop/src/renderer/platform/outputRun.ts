/**
 * The running export in the TanStack Query cache, and how the last ones ended. Built like the file check
 * (`file-check.ts`): the main process holds the run and says it in full whenever it changes, `followOutputRun` puts
 * each report into the cache for the whole app, and components read the cache.
 *
 * How an export ended also belongs to the main process, so a window that was reloaded during it still learns it. The
 * asking mutation puts the answer in with `setSessionOutputOutcome` or `setProjectOutputOutcome`.
 */
import { queryOptions, type QueryClient } from "@tanstack/react-query";
import type { ProjectExportResult, SessionOutputOutcome } from "../../shared/api.ts";
import type { Platform } from "./platform.ts";
import { invalidateExportComparisons, invalidateHistory, OVERVIEW_KEY, SESSION_KEY } from "./queries.ts";

const RUN_KEY = ["outputRun", "run"] as const;
const PROJECT_OUTCOME_KEY = ["outputRun", "projectOutcome"] as const;
const SESSION_OUTCOME = "outputOutcome";
const getSessionOutcomeKey = (sessionId: string) => [SESSION_KEY, sessionId, SESSION_OUTCOME] as const;

/**
 * Key for the mutations that start an export, of a session or of all: a run that was just asked for counts as running
 * before the main process has said so (`useMutationState`, `isMutating`).
 */
export const OUTPUT_RUN_MUTATION_KEY = ["outputRun", "start"] as const;

/** The export that runs, of a session or of all; `null` while none runs. Asked once, then kept in step. */
export function getOutputRunQuery(platform: Platform) {
  return queryOptions({ queryKey: RUN_KEY, queryFn: () => platform.getOutputRun(), staleTime: Infinity });
}

/**
 * Listens to what the main process says about the running export and puts it into the cache, whichever part of the app
 * started it. When it starts, the project's defaults and the history are asked for again: the first export asks for the
 * output folder and keeps it as the default (an undo step) before it starts, but is answered only at its end. Once it is over, everything it changed is asked for again: how it ended, how
 * each session's export compares with the session, and the project's figures. Called once for the app
 * (`PlatformProvider`).
 *
 * @returns Stops listening.
 */
export function followOutputRun(platform: Platform, client: QueryClient): () => void {
  return platform.onOutputRun((outputRun) => {
    const isNewRun = outputRun !== null && !client.getQueryData(RUN_KEY);
    client.setQueryData(RUN_KEY, outputRun);
    if (outputRun && !isNewRun) return;
    invalidateExportComparisons(client);
    void client.invalidateQueries({ queryKey: OVERVIEW_KEY });
    if (isNewRun) return invalidateHistory(client);
    void client.invalidateQueries({ queryKey: PROJECT_OUTCOME_KEY });
    void client.invalidateQueries({
      predicate: ({ queryKey }) => queryKey[0] === SESSION_KEY && queryKey[2] === SESSION_OUTCOME,
    });
  });
}

/** How the last export of the session ended; `null` when there is nothing left to say. */
export function getSessionOutputOutcomeQuery(platform: Platform, sessionId: string) {
  return queryOptions({
    queryKey: getSessionOutcomeKey(sessionId),
    queryFn: () => platform.getSessionOutputOutcome(sessionId),
    staleTime: Infinity,
  });
}

/**
 * Puts in how an export of the session ended, as the main process answered it; `null` when a new one starts or the
 * note about the last one was closed (`dismissSessionOutputOutcome`).
 */
export function setSessionOutputOutcome(
  client: QueryClient,
  sessionId: string,
  sessionOutputOutcome: SessionOutputOutcome | null,
): void {
  client.setQueryData(getSessionOutcomeKey(sessionId), sessionOutputOutcome);
}

/** How the last export of all sessions ended; `null` when there is nothing left to say. */
export function getProjectOutputOutcomeQuery(platform: Platform) {
  return queryOptions({
    queryKey: PROJECT_OUTCOME_KEY,
    queryFn: () => platform.getProjectOutputOutcome(),
    staleTime: Infinity,
  });
}

/** Puts in how an export of all sessions ended; `null` when a new one starts or the dialog about it was closed. */
export function setProjectOutputOutcome(client: QueryClient, projectExportResult: ProjectExportResult | null): void {
  client.setQueryData(PROJECT_OUTCOME_KEY, projectExportResult);
}
