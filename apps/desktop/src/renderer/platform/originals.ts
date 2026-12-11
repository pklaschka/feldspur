/**
 * Checking and searching originals (of a session, or of the whole project) in the TanStack Query cache: what runs and how the last run ended. Like
 * collecting (`collecting.ts`), both lie outside any component, so the progress is still there after a switch of room,
 * and the outcome is still there when the room opens again. The work runs in the main process; whoever starts it (the
 * room “Material”) writes what it hears in here.
 *
 * Neither is ever fetched: the main process pushes progress and answers once at the end, so the cache only holds what
 * was set.
 */
import { queryOptions, type QueryClient } from "@tanstack/react-query";
import type { OriginalsProgress, OriginalsSearch } from "../../shared/api.ts";
import { SESSION_KEY } from "./queries.ts";

/** A run on a session's originals that has not answered yet. */
export interface OriginalsRun {
  /**
   * What runs, in the main process's words for its progress: `check` reads every original again and compares size and
   * checksum, `search` searches a chosen folder for originals that are missing or changed.
   */
  task: OriginalsProgress["phase"];
  /** The last progress the main process reported; `null` until the first report. */
  progress: OriginalsProgress | null;
}

/** How the last run on a session's originals ended, as far as it still has something to say. */
export type OriginalsOutcome =
  /** Every original was read again; the session's view now knows each state. */
  | { kind: "checked" }
  /** A folder was searched; what was found is already linked. */
  | { kind: "searched"; result: OriginalsSearch }
  /** The run failed as a whole. */
  | { kind: "failed"; error: unknown };

const runKey = (sessionId: string) => [SESSION_KEY, sessionId, "originals", "run"] as const;
const outcomeKey = (sessionId: string) => [SESSION_KEY, sessionId, "originals", "outcome"] as const;

/** The run on the session's originals that has not answered yet; `null` while none runs. */
export function originalsRunQuery(sessionId: string) {
  return queryOptions({ queryKey: runKey(sessionId), queryFn: (): OriginalsRun | null => null, initialData: null });
}

/**
 * Sets the run on a session's originals, or changes it.
 *
 * @param next The new state, or a function from the current one (for progress, which only applies while it runs).
 */
export function setOriginalsRun(
  client: QueryClient,
  sessionId: string,
  next: OriginalsRun | null | ((now: OriginalsRun | null) => OriginalsRun | null),
): void {
  client.setQueryData(runKey(sessionId), next);
}

/** How the last run on the session's originals ended; `null` when there is nothing left to say. */
export function originalsOutcomeQuery(sessionId: string) {
  return queryOptions({
    queryKey: outcomeKey(sessionId),
    queryFn: (): OriginalsOutcome | null => null,
    initialData: null,
  });
}

/** Remembers how the last run on a session's originals ended, or (`null`) that the note about it was read. */
export function setOriginalsOutcome(client: QueryClient, sessionId: string, outcome: OriginalsOutcome | null): void {
  client.setQueryData(outcomeKey(sessionId), outcome);
}

const PROJECT_RUN_KEY = ["originals", "run"] as const;

/**
 * A check or search over the originals of the whole project (page “Originaldateien”) that has not answered yet;
 * `null` while none runs. Kept apart from the sessions' runs: it covers files of every session.
 */
export function projectOriginalsRunQuery() {
  return queryOptions({ queryKey: PROJECT_RUN_KEY, queryFn: (): OriginalsRun | null => null, initialData: null });
}

/** Sets the run over the whole project, or changes it (see `setOriginalsRun`). */
export function setProjectOriginalsRun(
  client: QueryClient,
  next: OriginalsRun | null | ((now: OriginalsRun | null) => OriginalsRun | null),
): void {
  client.setQueryData(PROJECT_RUN_KEY, next);
}
