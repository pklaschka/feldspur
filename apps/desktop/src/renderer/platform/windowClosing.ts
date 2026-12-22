/**
 * Saving what is typed before the window closes. Fields save as they are left; closing the window leaves none of them.
 * The main process therefore asks before it closes (`apps/desktop/src/main/window-closing.ts`), and the answer goes out
 * once everything typed is on its way into the project.
 *
 * Most fields need nothing for it: the one with the focus is left here. A field that also saves without being left
 * (after a pause in typing), or that stays open while another window is in front, registers its save with
 * `useSaveBeforeWindowCloses`.
 */
import type { QueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent } from "react";
import type { Platform } from "./platform.ts";

/** How long changes already on their way when the window closes are waited for: a collecting run takes minutes. */
const EARLIER_CHANGES_WAIT_DURATION_MS = 500;

const savesBeforeClosing = new Set<() => unknown>();

/** Lets the page draw and the calls asked for go out. */
const waitForNextTask = () => new Promise((resolve) => setTimeout(resolve));

/** Whether a change is on its way that the window has to wait for. */
const hasAwaitedChange = (client: QueryClient, closingAtMs: number) =>
  client
    .getMutationCache()
    .getAll()
    .some(
      ({ state }) =>
        state.status === "pending" &&
        (state.submittedAt >= closingAtMs || Date.now() - closingAtMs < EARLIER_CHANGES_WAIT_DURATION_MS),
    );

/** Leaves the field with the focus, runs the registered saves and waits until the changes have arrived or failed. */
async function saveEverythingTyped(client: QueryClient): Promise<void> {
  const closingAtMs = Date.now();
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  await waitForNextTask();
  await Promise.allSettled([...savesBeforeClosing].map(async (save) => save()));
  // Twice without a change on its way: a line waiting for the one before it sends its change only then.
  for (let quietCount = 0; quietCount < 2; quietCount = hasAwaitedChange(client, closingAtMs) ? 0 : quietCount + 1)
    await waitForNextTask();
}

/**
 * Answers the main process when it asks to save before the window closes. Called once for the app (`PlatformProvider`).
 *
 * @returns Stops listening.
 */
export function followWindowClosing(platform: Platform, client: QueryClient): () => void {
  return platform.onWindowClosing(() => saveEverythingTyped(client));
}

/**
 * Runs `save` before the window closes, for as long as the component is there.
 *
 * @param save Saves what is typed; does nothing when all of it is saved. A promise it returns is waited for.
 */
export function useSaveBeforeWindowCloses(save: () => unknown): void {
  const runSave = useEffectEvent(save);
  // Syncs the saves run before the window closes with this component being there.
  useEffect(() => {
    const saveBeforeClosing = () => runSave();
    savesBeforeClosing.add(saveBeforeClosing);
    return () => void savesBeforeClosing.delete(saveBeforeClosing);
  }, []);
}
