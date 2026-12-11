/**
 * Collecting in the TanStack Query cache: the collection that is running and, per session, how the last one ended.
 * Both lie outside any component, so progress and “Abbrechen” are still there after a switch of room or session, and
 * the bar on the left can show them everywhere.
 *
 * The data flows one way: a component starts the mutation (`collectMutation`), the main process does the work and
 * reports, this file writes each report into the cache, and components read the cache. Nothing outside this file
 * writes the two entries, apart from closing a note that was read (`dismissCollected`).
 *
 * Neither is ever fetched: the main process pushes progress and answers once at the end, so the cache only holds what
 * was set.
 */
import { mutationOptions, queryOptions, type QueryClient } from "@tanstack/react-query";
import type { WireError } from "@feldspur/core/errors";
import type { ImportWarning } from "@feldspur/media";
import type { ImportProgress, ImportResult, OtherDay } from "../../shared/api.ts";
import type { Platform } from "./platform.ts";
import { SESSION_KEY, setSessionView } from "./queries.ts";

/** A collection that is running. At most one runs at a time. */
export interface Collecting {
  /** The session the files go to. */
  sessionId: string;
  /** The last progress the main process reported; `null` until the first report. */
  progress: ImportProgress | null;
  /** “Abbrechen” was asked for; it is over once the main process has answered. */
  cancelling: boolean;
}

/** How a session's last collection ended, as far as it still needs a look. */
export type Collected =
  /**
   * Taken over, but not without remarks: files that were skipped, files about which something stayed unknown, or
   * files of another day than the session's.
   */
  | {
      kind: "done";
      warnings: { fileName: string; kind: ImportWarning }[];
      skipped: WireError | null;
      otherDays: OtherDay[];
    }
  /** Cancelled: nothing was taken over. */
  | { kind: "cancelled"; read: number; total: number }
  /** Failed as a whole: nothing was taken over. */
  | { kind: "failed"; error: unknown };

const COLLECTING_KEY = ["collecting"] as const;
const collectedKey = (sessionId: string) => [SESSION_KEY, sessionId, "collected"] as const;

/** The running collection; `null` while none runs. */
export function collectingQuery() {
  return queryOptions({ queryKey: COLLECTING_KEY, queryFn: (): Collecting | null => null, initialData: null });
}

/** What one collection reads, and where to. */
interface CollectJob {
  /** The session the files go to. */
  sessionId: string;
  /** Files and folders; folders are searched through. */
  paths: string[];
}

/** What `importPaths` replies when files were taken over. */
export type Taken = Exclude<ImportResult, { cancelled: unknown }>;

/**
 * Sets the running collection, or changes it.
 *
 * @param next The new state, or a function from the current one (for progress and “cancelling”, which only apply
 *   while a collection runs).
 */
function setCollecting(
  client: QueryClient,
  next: Collecting | null | ((now: Collecting | null) => Collecting | null),
): void {
  client.setQueryData(COLLECTING_KEY, next);
}

/** How the session's last collection ended; `null` when there is nothing left to say. */
export function collectedQuery(sessionId: string) {
  return queryOptions({
    queryKey: collectedKey(sessionId),
    queryFn: (): Collected | null => null,
    initialData: null,
  });
}

/** Remembers how a session's collection ended, or (`null`) that there is nothing left to say. */
function setCollected(client: QueryClient, sessionId: string, collected: Collected | null): void {
  client.setQueryData(collectedKey(sessionId), collected);
}

/** The note about how a session's collection ended was read: forgets it. */
export function dismissCollected(client: QueryClient, sessionId: string): void {
  setCollected(client, sessionId, null);
}

/**
 * The files of another day stay in the session: forgets the question about that day, and the whole note if nothing
 * else is left to say.
 *
 * @param date The calendar day, “2026-09-15”.
 */
export function keepOtherDay(client: QueryClient, sessionId: string, date: string): void {
  const now = client.getQueryData(collectedQuery(sessionId).queryKey);
  if (now?.kind !== "done") return;
  const otherDays = now.otherDays.filter((day) => day.date !== date);
  const empty = otherDays.length === 0 && now.warnings.length === 0 && !now.skipped;
  setCollected(client, sessionId, empty ? null : { ...now, otherDays });
}

/**
 * One collection from start to end, for `useMutation`: asks the main process to read the files and keeps the cache
 * in step with what it reports (running, progress, the new view, how it ended). The callbacks belong to the mutation,
 * not to a component, so they also run when the room that started it has been left meanwhile.
 *
 * @param onTaken Called once files were taken over, after the cache holds the new view (for a message).
 */
export function collectMutation(platform: Platform, client: QueryClient, onTaken?: (result: Taken) => void) {
  return mutationOptions({
    mutationKey: ["collect"],
    mutationFn: (job: CollectJob) => platform.importPaths(job.sessionId, job.paths),
    onMutate: ({ sessionId }) => {
      setCollected(client, sessionId, null);
      setCollecting(client, { sessionId, progress: null, cancelling: false });
      const stop = platform.onImportProgress((progress) =>
        setCollecting(client, (now) => (now?.sessionId === progress.sessionId ? { ...now, progress } : now)),
      );
      return { stop };
    },
    onSettled: (_result, _error, _job, context) => {
      context?.stop();
      setCollecting(client, null);
    },
    onSuccess: (result, { sessionId }) => {
      if ("cancelled" in result) return setCollected(client, sessionId, { kind: "cancelled", ...result.cancelled });
      setSessionView(client, sessionId, result.view);
      const { warnings, skipped, otherDays } = result;
      if (warnings.length > 0 || skipped || otherDays.length > 0)
        setCollected(client, sessionId, { kind: "done", warnings, skipped, otherDays });
      onTaken?.(result);
    },
    onError: (error, { sessionId }) => setCollected(client, sessionId, { kind: "failed", error }),
  });
}

/**
 * Asks the main process to stop the running collection; nothing is taken over then. The cache says “cancelling”
 * until the main process has answered. Does nothing when none runs or it is already being cancelled.
 */
export function cancelCollecting(platform: Platform, client: QueryClient): void {
  const now = client.getQueryData(collectingQuery().queryKey);
  if (!now || now.cancelling) return;
  setCollecting(client, { ...now, cancelling: true });
  void platform.cancelImport(now.sessionId);
}
