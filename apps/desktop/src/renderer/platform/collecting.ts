/**
 * Collecting in the TanStack Query cache: the collecting run and, per session, how the last one ended.
 * Both are kept outside any component, so progress and “Abbrechen” are still there after a switch of room or session,
 * and the bar on the left can show them everywhere.
 *
 * The collecting run belongs to the main process, like the project itself: it says the state in full whenever it
 * changes, `followCollecting` puts each report into the cache for the whole app, and components read the cache.
 * Nothing in the UI makes that state up. How a collecting run ended is the main process's answer to whoever asked; the
 * asking mutation puts it in with `setCollected`, as it does with the session's new view.
 */
import { queryOptions, type QueryClient } from "@tanstack/react-query";
import type { WireError } from "@feldspur/core/errors";
import type { Collecting, ImportedFileWarning, OtherDate } from "../../shared/api/index.ts";
import type { Platform } from "./platform.ts";
import { SESSION_KEY } from "./queries.ts";

/** How a session's last collecting run ended, as far as it still needs a look. */
export type Collected =
  /**
   * Taken over, but not without remarks: files that were skipped, files about which something stayed unknown, or
   * files of another day than the session's.
   */
  | {
      kind: "done";
      /** As reading found them; the room shows those that still apply. */
      warnings: ImportedFileWarning[];
      skipped: WireError | null;
      /** Paths of the skipped files and folders, to try them again. */
      skippedPaths: string[];
      otherDates: OtherDate[];
    }
  /** Cancelled: nothing was taken over. */
  | { kind: "cancelled"; read: number; total: number }
  /** Failed as a whole: nothing was taken over. */
  | { kind: "failed"; error: unknown };

const COLLECTING_KEY = ["collecting"] as const;

/**
 * Listens to what the main process says about the collecting run and puts it into the cache, whichever part of
 * the app started it and whether that part is still on screen. Called once for the app (`PlatformProvider`).
 *
 * @returns Stops listening.
 */
export function followCollecting(platform: Platform, client: QueryClient): () => void {
  return platform.onCollecting((collecting) => client.setQueryData(COLLECTING_KEY, collecting));
}

/** The collecting run; `null` while none runs. Asked once, then kept in step by `followCollecting`. */
export function getCollectingQuery(platform: Platform) {
  return queryOptions({
    queryKey: COLLECTING_KEY,
    queryFn: (): Promise<Collecting | null> => platform.getCollecting(),
    staleTime: Infinity,
  });
}

/** How the session's last collecting run ended; `null` when there is nothing left to say. */
export function getCollectedQuery(sessionId: string) {
  return queryOptions({
    queryKey: getCollectedKey(sessionId),
    queryFn: (): Collected | null => null,
    initialData: null,
  });
}

/**
 * Puts in how a session's collecting run ended, as the main process answered it; `null` when a new one starts or the
 * note about the last one was read.
 */
export function setCollected(client: QueryClient, sessionId: string, collected: Collected | null): void {
  client.setQueryData(getCollectedKey(sessionId), collected);
}

/**
 * The files of another day stay in the session: forgets the question about that day. Whether the note has anything
 * left to say is for the note to judge (`ImportResultNotes.tsx`).
 *
 * @param plainDateString The calendar day, “2026-09-15”.
 */
export function keepOtherDate(client: QueryClient, sessionId: string, plainDateString: string): void {
  const collected = client.getQueryData(getCollectedQuery(sessionId).queryKey);
  if (collected?.kind !== "done") return;
  const otherDates = collected.otherDates.filter((day) => day.plainDateString !== plainDateString);
  setCollected(client, sessionId, { ...collected, otherDates });
}

function getCollectedKey(sessionId: string) {
  return [SESSION_KEY, sessionId, "collected"] as const;
}
