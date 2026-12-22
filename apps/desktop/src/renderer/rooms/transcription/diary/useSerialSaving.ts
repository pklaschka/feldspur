/**
 * Saving from the diary transcription sheet: one change after the other, with the state the sheet shows beside the text
 * (“Speichert…”, “✓ Gespeichert”, or the error with “Noch einmal”).
 */
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import type { SessionView } from "../../../../shared/api.ts";
import { setSessionView } from "../../../platform/index.ts";

/** How the last save of the sheet stands. */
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

/** What `useSerialSaving` gives the sheet. */
export interface SerialSaving {
  status: SavingStatus;
  /** When the last save that arrived was sent (ms since 1970); 0 before the first. */
  savedAt: number;
  /** Why the last save failed; `null` unless `status` is `failed`. */
  error: unknown;
  /**
   * Runs a change after all changes asked for before it.
   *
   * @param change Makes the call and resolves with the session's new view, or with `null` when it finds nothing to
   *   save once it is its turn.
   * @returns Whether the change (and nothing before it) failed: `true` when the project holds it now.
   */
  run: (change: () => Promise<SessionView | null>) => Promise<boolean>;
}

/**
 * A queue of changes to one session that run strictly one after the other, so a text typed on is never overtaken by
 * the save before it. Each reply goes straight into the cache, also after the sheet was left (a text saved while
 * leaving still arrives).
 */
export function useSerialSaving(sessionId: string): SerialSaving {
  const queryClient = useQueryClient();
  const [state, setState] = useState<{ status: SavingStatus; savedAt: number; error: unknown }>({
    status: "idle",
    savedAt: 0,
    error: null,
  });
  // The last change asked for; the next one waits for it.
  const lastChangeRef = useRef<Promise<boolean>>(Promise.resolve(true));
  const run = (change: () => Promise<SessionView | null>): Promise<boolean> => {
    const thisChange = lastChangeRef.current.then(async () => {
      const sentAt = Date.now();
      try {
        const pendingSessionView = change();
        setState((previous) => ({ ...previous, status: "saving", error: null }));
        const sessionView = await pendingSessionView;
        if (sessionView === null) {
          // Nothing to save: the state before stands again, unless a failure was just retried into nothing.
          setState((previous) => ({ ...previous, status: previous.savedAt > 0 ? "saved" : "idle" }));
          return true;
        }
        setSessionView(queryClient, sessionId, sessionView);
        setState({ status: "saved", savedAt: sentAt, error: null });
        return true;
      } catch (error) {
        setState((previous) => ({ ...previous, status: "failed", error }));
        return false;
      }
    });
    lastChangeRef.current = thisChange;
    return thisChange;
  };
  return { ...state, run };
}
