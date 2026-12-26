/**
 * Changes the project file did not take, the part without React: which ones the band „Nicht gespeichert“ holds, and
 * what „Erneut versuchen“ does with them.
 *
 * A change reaches the main process as a mutation (TanStack Query). When the storage refuses its step (drive gone,
 * read-only, full, locked; `core/db/save.changeNotSaved`), SQLite has rolled it back as a whole: nothing of it is in the
 * file. The band holds the failed mutation itself. Running it again (`Mutation.execute` with its variables) repeats the
 * change exactly: the same call, and the same callbacks as the first time (the reply goes into the cache, a dialog that
 * waited for it closes, the component that shows its error sees it pass).
 *
 * Several failed changes are held in the order they were made, and „Erneut versuchen“ runs them again in that order,
 * each after the one before has saved: a later change may build on an earlier one. A change the storage refuses again
 * stops the round, and it and the rest stay held. A change that now fails for another reason (the row is gone) leaves
 * the band; its own message tells why, as for any failed change. When none is left, the band says which ones are saved
 * again, until it is closed or the next change fails.
 *
 * The band belongs to one project file: a change of another file (one that failed after a switch) is not held, and
 * what was held for the old file is not shown for the new one.
 */
import type { Mutation, QueryClient } from "@tanstack/react-query";
import { findChangeNotSavedValues, type ChangeNotSavedValues } from "@feldspur/core/save-failure";

/** Any mutation of the app: the band only runs it again and reads its error. */
type AnyMutation = Mutation<unknown, unknown, unknown, unknown>;

/** A change the project file did not take, held so „Erneut versuchen“ can run it again. */
interface UnsavedChange {
  /** The failed mutation; running it again repeats the change. */
  mutation: AnyMutation;
  /** Its last error, for the sentence that says why it was not saved and what to do. */
  error: unknown;
  /** What the error says: step, file, reason. */
  changeNotSavedValues: ChangeNotSavedValues;
}

/**
 * What the band says: that changes were not saved (red, with „Erneut versuchen“), or that they are saved again (green,
 * with a cross that closes it). Each names the project file it belongs to.
 */
export type UnsavedChangesBand =
  | {
      kind: "unsaved";
      projectPath: string;
      /** In the order they were made; never empty. */
      unsavedChanges: readonly UnsavedChange[];
      /** „Erneut versuchen“ is running. */
      isRetrying: boolean;
    }
  | {
      kind: "savedAgain";
      projectPath: string;
      /** Labels of the steps that are saved now, in the order they were made; never empty. */
      savedSteps: readonly string[];
    };

/** The band's state for one window, outside React (`useUnsavedChanges` reads it with `useSyncExternalStore`). */
export interface UnsavedChangesStore {
  /** For `useSyncExternalStore`: what the band says now; null while it is not there. */
  getBand: () => UnsavedChangesBand | null;
  /** For `useSyncExternalStore`: tells `listener` about every change of the band. */
  subscribe: (listener: () => void) => () => void;
  /**
   * Holds every change of `client` that the project file does not take, and tells `onUnsavedChange` about each one,
   * also when a held change fails again.
   *
   * @returns The function that stops following.
   */
  followMutations: (client: QueryClient, onUnsavedChange: (change: UnsavedChange) => void) => () => void;
  /**
   * „Erneut versuchen“: runs the held changes of `projectPath` again, oldest first (rules at the top of this file).
   *
   * @returns What the band says afterwards.
   */
  retryUnsavedChanges: (projectPath: string) => Promise<UnsavedChangesBand | null>;
  /** Takes the green band away (its cross). */
  closeSavedAgainBand: () => void;
}

/** Creates the band's state for one window (once, in the frame). */
export function createUnsavedChangesStore(): UnsavedChangesStore {
  let band: UnsavedChangesBand | null = null;
  const listeners = new Set<() => void>();
  const setBand = (changedBand: UnsavedChangesBand | null) => {
    band = changedBand;
    for (const listener of listeners) listener();
  };

  /** Runs the held changes again in order; stops at the first the storage refuses again. */
  async function runHeldChangesAgain(heldChanges: readonly UnsavedChange[]) {
    const settledMutations = new Set<AnyMutation>();
    const savedSteps: string[] = [];
    for (const { mutation, changeNotSavedValues } of heldChanges) {
      try {
        await mutation.execute(mutation.state.variables);
        savedSteps.push(changeNotSavedValues.stepLabel);
      } catch (error) {
        // Refused again: it took its new error in the band (`followMutations`), and the later ones wait behind it.
        if (findChangeNotSavedValues(error)) break;
      }
      settledMutations.add(mutation);
    }
    return { settledMutations, savedSteps };
  }

  return {
    getBand: () => band,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    followMutations: (client, onUnsavedChange) =>
      client.getMutationCache().subscribe((event) => {
        if (event.type !== "updated" || event.action.type !== "error") return;
        const values = findChangeNotSavedValues(event.action.error);
        if (!values) return;
        const change: UnsavedChange = {
          mutation: event.mutation,
          error: event.action.error,
          changeNotSavedValues: values,
        };
        setBand(getBandWithUnsavedChange(band, change));
        onUnsavedChange(change);
      }),
    retryUnsavedChanges: async (projectPath) => {
      if (band?.kind !== "unsaved" || band.projectPath !== projectPath || band.isRetrying) return band;
      setBand({ ...band, isRetrying: true });
      const { settledMutations, savedSteps } = await runHeldChangesAgain(band.unsavedChanges);
      setBand(getBandAfterRetry(band, settledMutations, savedSteps));
      return band;
    },
    closeSavedAgainBand: () => {
      if (band?.kind === "savedAgain") setBand(null);
    },
  };
}

/** The band with one more failed change; a change already held takes its new error in its place. */
function getBandWithUnsavedChange(band: UnsavedChangesBand | null, change: UnsavedChange): UnsavedChangesBand {
  const heldChanges =
    band?.kind === "unsaved" && band.projectPath === change.changeNotSavedValues.path ? band.unsavedChanges : [];
  const isHeld = heldChanges.some((heldChange) => heldChange.mutation === change.mutation);
  return {
    kind: "unsaved",
    projectPath: change.changeNotSavedValues.path,
    unsavedChanges: isHeld
      ? heldChanges.map((heldChange) => (heldChange.mutation === change.mutation ? change : heldChange))
      : [...heldChanges, change],
    isRetrying: band?.kind === "unsaved" && band.projectPath === change.changeNotSavedValues.path && band.isRetrying,
  };
}

/**
 * The band after a round of „Erneut versuchen“: without the changes that settled (saved, or failed for another
 * reason); green when none is left and at least one was saved, gone when none was saved.
 */
function getBandAfterRetry(
  band: UnsavedChangesBand | null,
  settledMutations: ReadonlySet<AnyMutation>,
  savedSteps: readonly string[],
): UnsavedChangesBand | null {
  if (band?.kind !== "unsaved") return band;
  const unsavedChanges = band.unsavedChanges.filter((change) => !settledMutations.has(change.mutation));
  if (unsavedChanges.length) return { ...band, unsavedChanges, isRetrying: false };
  return savedSteps.length ? { kind: "savedAgain", projectPath: band.projectPath, savedSteps } : null;
}
