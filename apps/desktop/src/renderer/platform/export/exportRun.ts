/**
 * The running export in the TanStack Query cache, and how the last ones ended. Built like the file check
 * (`file-check.ts`): the main process holds the run and says it in full whenever it changes, `followExportRun` puts
 * each report into the cache for the whole app, and components read the cache.
 *
 * How an export ended also belongs to the main process, so a window that was reloaded during it still learns it. The
 * asking mutation puts the answer in with `setSessionExportOutcome` or `setProjectExportOutcome`.
 */
import { queryOptions, type QueryClient } from "@tanstack/react-query";
import type { ProjectExportOutcome, SessionExportOutcome } from "../../../shared/api/index.ts";
import type { Platform } from "../platform.ts";
import { invalidateExportComparisons, invalidateHistory, OVERVIEW_KEY, SESSION_KEY } from "../queries.ts";

const RUN_KEY = ["exportRun", "run"] as const;
const PROJECT_OUTCOME_KEY = ["exportRun", "projectOutcome"] as const;
const SESSION_OUTCOME = "exportOutcome";

/**
 * Key for the mutations that start an export, of a session or of all: a run that was just asked for counts as running
 * before the main process has said so (`useMutationState`, `isMutating`).
 */
export const EXPORT_RUN_MUTATION_KEY = ["exportRun", "start"] as const;

/**
 * Listens to what the main process says about the running export and puts it into the cache, whichever part of the app
 * started it. When it starts, the project's defaults and the history are asked for again: the first export asks for the
 * export folder and keeps it as the default (an undo step) before it starts, but is answered only at its end. How the
 * last export of all sessions ended is asked for again as well, because the export of one session makes the main
 * process forget it, and its dialog must not stay open over the run. Once it
 * is over, everything it changed is asked for again: how it ended, how each session's export compares with the session,
 * and the project's figures. Called once for the app (`PlatformProvider`).
 *
 * The run stays in the cache as it was said last until how it ended and how the sessions' exports compare now are
 * answered. Otherwise the room “Ausgabe” would show for a moment what it knew before the export (“Noch nicht
 * ausgegeben.” with a button that starts another one), give that card the focus and lose it with the card.
 *
 * @returns Stops listening.
 */
export function followExportRun(platform: Platform, client: QueryClient): () => void {
  /** Counts what the main process said, so that an end still waiting for its answers notices a run started since. */
  let announcementCount = 0;
  let isEndWaitingForAnswers = false;
  return platform.onExportRun((exportRun) => {
    announcementCount += 1;
    if (exportRun) {
      const isNewRun = isEndWaitingForAnswers || !client.getQueryData(RUN_KEY);
      isEndWaitingForAnswers = false;
      client.setQueryData(RUN_KEY, exportRun);
      if (!isNewRun) return;
      void invalidateExportComparisons(client);
      void client.invalidateQueries({ queryKey: OVERVIEW_KEY });
      // The main process forgets how “Alle Einsätze ausgeben” ended as soon as one session is exported alone.
      void client.invalidateQueries({ queryKey: PROJECT_OUTCOME_KEY });
      invalidateHistory(client);
      return;
    }
    const endAnnouncementCount = announcementCount;
    isEndWaitingForAnswers = true;
    void client.invalidateQueries({ queryKey: OVERVIEW_KEY });
    void client.invalidateQueries({ queryKey: PROJECT_OUTCOME_KEY });
    const sessionAnswers = [
      invalidateExportComparisons(client),
      client.invalidateQueries({
        predicate: ({ queryKey }) => queryKey[0] === SESSION_KEY && queryKey[2] === SESSION_OUTCOME,
      }),
    ];
    void Promise.allSettled(sessionAnswers).then(() => {
      if (announcementCount !== endAnnouncementCount) return;
      isEndWaitingForAnswers = false;
      client.setQueryData(RUN_KEY, null);
    });
  });
}

/**
 * The export that runs, of a session or of all; `null` while none runs. Asked once, then kept in step. After its end it
 * stays a moment longer, until what it changed is answered (`followExportRun`).
 */
export function getExportRunQuery(platform: Platform) {
  return queryOptions({ queryKey: RUN_KEY, queryFn: () => platform.getExportRun(), staleTime: Infinity });
}

/** How the last export of the session ended; `null` when there is nothing left to say. */
export function getSessionExportOutcomeQuery(platform: Platform, sessionId: string) {
  return queryOptions({
    queryKey: getSessionOutcomeKey(sessionId),
    queryFn: () => platform.getSessionExportOutcome(sessionId),
    staleTime: Infinity,
  });
}

/**
 * Puts in how an export of the session ended, as the main process answered it; `null` when a new one starts or the
 * note about the last one was closed (`dismissSessionExportOutcome`).
 */
export function setSessionExportOutcome(
  client: QueryClient,
  sessionId: string,
  sessionExportOutcome: SessionExportOutcome | null,
): void {
  client.setQueryData(getSessionOutcomeKey(sessionId), sessionExportOutcome);
}

/** How the last export of all sessions ended; `null` when there is nothing left to say. */
export function getProjectExportOutcomeQuery(platform: Platform) {
  return queryOptions({
    queryKey: PROJECT_OUTCOME_KEY,
    queryFn: () => platform.getProjectExportOutcome(),
    staleTime: Infinity,
  });
}

/** Puts in how an export of all sessions ended; `null` when a new one starts or the dialog about it was closed. */
export function setProjectExportOutcome(client: QueryClient, projectExportOutcome: ProjectExportOutcome | null): void {
  client.setQueryData(PROJECT_OUTCOME_KEY, projectExportOutcome);
}

function getSessionOutcomeKey(sessionId: string) {
  return [SESSION_KEY, sessionId, SESSION_OUTCOME] as const;
}
