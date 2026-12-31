/**
 * Saving what is typed before the window closes or another project opens. Fields save as they are left; neither of the
 * two leaves them. The main process therefore asks before (`apps/desktop/src/main/window/window-closing.ts`), and the answer goes
 * out once everything typed is in the project, or could not be saved: then the main process asks the person.
 *
 * Most fields need nothing for it: the one with the focus is left here. A field that also saves without being left
 * (after a pause in typing), or that stays open while another window is in front, registers its save with
 * `useSaveBeforeWindowCloses`. Text that is kept outside the project on purpose or for want of a save says so with
 * `askBeforeLosingText`.
 */
import { toMilliseconds } from "@feldspur/core/time";
import type { QueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent } from "react";
import type { Platform } from "./platform.ts";

/** How long changes already on their way when the window closes are waited for: a collecting run takes minutes. */
const EARLIER_CHANGES_WAIT_DURATION_MS = toMilliseconds({ milliseconds: 500 });

/** The registered saves by when they run, in this order: an older text never comes after a newer one of its field. */
const savesBeforeClosing = {
  /** Saves again what failed before. */
  failedChanges: new Set<() => unknown>(),
  /** Saves what is typed. */
  typed: new Set<() => unknown>(),
} as const satisfies Record<string, Set<() => unknown>>;

/** When a save runs before the window closes: a key of `savesBeforeClosing`. */
type SavePhase = keyof typeof savesBeforeClosing;

const lossChecks: (() => boolean)[] = [];

/**
 * `meta` of a mutation that switches the project. The main process answers it only once everything typed is saved, so
 * saving must not wait for it.
 */
export const PROJECT_SWITCH_META = { isProjectSwitch: true } as const;

/**
 * Answers the main process when it asks to save before the window closes or another project opens. Called once for the app (`PlatformProvider`).
 *
 * @returns Stops listening.
 */
export function followWindowClosing(platform: Platform, client: QueryClient): () => void {
  return platform.onWindowClosing(() => saveEverythingTyped(client));
}

/**
 * Runs `save` before the window closes or another project opens, for as long as the component is there.
 *
 * @param save Saves what is typed; does nothing when all of it is saved. A promise it returns is waited for. `false`
 *   says that it could not save; a change (mutation) that fails is noticed without that.
 * @param phase `"failedChanges"` for saving again what failed before; it runs before everything typed.
 */
export function useSaveBeforeWindowCloses(save: () => unknown, phase: SavePhase = "typed"): void {
  const runSave = useEffectEvent(save);
  // Syncs the saves run before the window closes with this component being there.
  useEffect(() => {
    const saves = savesBeforeClosing[phase];
    const saveBeforeClosing = () => runSave();
    saves.add(saveBeforeClosing);
    return () => void saves.delete(saveBeforeClosing);
  }, [phase]);
}

/**
 * Has the person asked before the window closes or another project opens while `hasUnsavedText` says that typed text would be lost: one that is
 * kept only until restart and that no save brings into the project by itself. Called once, by the module that keeps it.
 */
export function askBeforeLosingText(hasUnsavedText: () => boolean): void {
  lossChecks.push(hasUnsavedText);
}

/**
 * Saves again what failed before, leaves the field with the focus, runs the registered saves and waits until the
 * changes have arrived or failed.
 *
 * @returns Whether everything is saved: no save said otherwise, no change failed meanwhile, and no text is
 *   left that only the UI has (`askBeforeLosingText`).
 */
async function saveEverythingTyped(client: QueryClient): Promise<boolean> {
  const closingAtMs = Date.now();
  let hasFailedChange = false;
  const stopFollowing = client.getMutationCache().subscribe((event) => {
    if (event.type === "updated" && event.action.type === "error") hasFailedChange = true;
  });
  try {
    const areFailedChangesSaved = await runSaves("failedChanges");
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    await waitForNextTask();
    const isTypedSaved = await runSaves("typed");
    // Twice without a change on its way: a line waiting for the one before it sends its change only then.
    for (let quietCount = 0; quietCount < 2; quietCount = hasAwaitedChange(client, closingAtMs) ? 0 : quietCount + 1)
      await waitForNextTask();
    return areFailedChangesSaved && isTypedSaved && !hasFailedChange && !lossChecks.some((hasText) => hasText());
  } finally {
    stopFollowing();
  }
}

/** Runs the registered saves of a phase; `false` when one of them says it could not save, or throws. */
async function runSaves(phase: SavePhase): Promise<boolean> {
  const results = await Promise.allSettled([...savesBeforeClosing[phase]].map(async (save) => save()));
  return results.every((result) => result.status === "fulfilled" && result.value !== false);
}

/** Lets the page draw and the calls asked for go out. */
function waitForNextTask() {
  return new Promise((resolve) => setTimeout(resolve));
}

/** Whether a change is on its way that the window has to wait for. */
function hasAwaitedChange(client: QueryClient, closingAtMs: number) {
  return client
    .getMutationCache()
    .getAll()
    .some(
      ({ state, meta }) =>
        !meta?.isProjectSwitch &&
        state.status === "pending" &&
        (state.submittedAt >= closingAtMs || Date.now() - closingAtMs < EARLIER_CHANGES_WAIT_DURATION_MS),
    );
}
