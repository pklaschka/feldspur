/**
 * Collecting in the TanStack Query cache: the collection that is running and, per session, how the last one ended.
 * Both lie outside any component, so progress and “Abbrechen” are still there after a switch of room or session, and
 * the bar on the left can show them everywhere. The work itself runs in the main process; whoever starts it (the room
 * “Material”) writes what it hears in here.
 *
 * Neither is ever fetched: the main process pushes progress and answers once at the end, so the cache only holds what
 * was set.
 */
import { queryOptions, type QueryClient } from "@tanstack/react-query";
import type { WireError } from "@feldspur/core/errors";
import type { ImportWarning } from "@feldspur/media";
import type { ImportProgress } from "../../shared/api.ts";
import { SESSION_KEY } from "./queries.ts";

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
  /** Taken over, but not without remarks: files that were skipped, or files about which something stayed unknown. */
  | { kind: "done"; warnings: { fileName: string; kind: ImportWarning }[]; skipped: WireError | null }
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

/**
 * Sets the running collection, or changes it.
 *
 * @param next The new state, or a function from the current one (for progress and “cancelling”, which only apply
 *   while a collection runs).
 */
export function setCollecting(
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

/** Remembers how a session's collection ended, or (`null`) that the note about it was read. */
export function setCollected(client: QueryClient, sessionId: string, collected: Collected | null): void {
  client.setQueryData(collectedKey(sessionId), collected);
}
