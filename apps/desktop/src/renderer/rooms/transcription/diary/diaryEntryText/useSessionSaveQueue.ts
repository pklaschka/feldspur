/**
 * Saving from the diary transcription sheet and from the description of an image: one change after the other, with the
 * state shown beside the text (“Speichert…”, “✓ Gespeichert”, or the error with “Noch einmal”).
 */
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { SessionView } from "../../../../../shared/api/index.ts";
import { setSessionView } from "../../../../platform/index.ts";
import { createSerialQueue } from "../../serialQueue.ts";

/** The queue of changes to a session that `useSessionSaveQueue` holds, with the state of its last save. */
export interface SessionSaveQueue {
  savingStatus: SavingStatus;
  /** When the last save that arrived was sent (ms since 1970); 0 before the first. */
  savedAt: number;
  /** Why the last save failed; `null` unless `savingStatus` is `failed`. */
  error: unknown;
  /**
   * Runs a change after all changes asked for before it.
   *
   * @param change Makes the call and resolves with the session's new view, or with `null` when it finds nothing to
   *   save once it is its turn.
   * @returns Whether the project holds the change now; whether a change before it arrived plays no part.
   */
  run: (change: () => Promise<SessionView | null>) => Promise<boolean>;
}

/** The status of the last save of the queue. */
const SAVING_STATUSES = {
  /** Nothing was saved since the sheet opened. */
  idle: true,
  /** A change is on its way to the project. */
  saving: true,
  /** The last change has arrived. */
  saved: true,
  /** The last change did not arrive; what was typed is still in the sheet. */
  failed: true,
} as const satisfies Record<string, true>;

/** The state of the last save: a key of `SAVING_STATUSES`. */
type SavingStatus = keyof typeof SAVING_STATUSES;

/**
 * A queue of changes to one session that run strictly one after the other, so a text typed on is never overtaken by
 * the save before it. Each reply goes straight into the cache, also after the sheet was left (a text saved while
 * leaving still arrives).
 */
export function useSessionSaveQueue(sessionId: string): SessionSaveQueue {
  const queryClient = useQueryClient();
  const [state, setState] = useState<{ savingStatus: SavingStatus; savedAt: number; error: unknown }>({
    savingStatus: "idle",
    savedAt: 0,
    error: null,
  });
  const [serialQueue] = useState(createSerialQueue);
  const run = (change: () => Promise<SessionView | null>): Promise<boolean> =>
    serialQueue.run(async () => {
      const sentAt = Date.now();
      try {
        const pendingSessionView = change();
        setState((previous) => ({ ...previous, savingStatus: "saving", error: null }));
        const sessionView = await pendingSessionView;
        if (sessionView === null) {
          // Nothing to save: back to the status before this run, except that a previous `failed` is cleared.
          setState((previous) => ({ ...previous, savingStatus: previous.savedAt > 0 ? "saved" : "idle" }));
          return true;
        }
        setSessionView(queryClient, sessionId, sessionView);
        setState({ savingStatus: "saved", savedAt: sentAt, error: null });
        return true;
      } catch (error) {
        // A name of its own: the React Compiler skips a function in which a callback uses the variable of a `catch`.
        const savingError = error;
        setState((previous) => ({ ...previous, savingStatus: "failed", error: savingError }));
        return false;
      }
    });
  return { ...state, run };
}
