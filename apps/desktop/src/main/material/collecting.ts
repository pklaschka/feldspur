/**
 * The collecting run, as the UI gets to know it: the main process holds the state and says it in full whenever
 * it changes, so no window has to piece it together from single reports. `ipc/sessions.ts` does the collecting and
 * reports here; the UI listens (`onCollecting`) and can ask (`getCollecting`), for example after it was reloaded.
 */
import { IPC, type Collecting } from "../../shared/api/index.ts";
import { getMainWindow } from "../window/index.ts";

let running: Collecting | null = null;

/**
 * Remembers the collecting run and tells the window.
 *
 * @param next The new state in full, `null` once collecting is over, or a function from the current state (for a
 *   change that only applies while one runs).
 */
export function reportCollecting(next: Collecting | null | ((now: Collecting) => Collecting)): void {
  if (typeof next === "function") {
    if (!running) return;
    running = next(running);
  } else running = next;
  const contents = getMainWindow()?.webContents;
  if (contents && !contents.isDestroyed()) contents.send(IPC.collecting, running);
}

/** The collecting run right now; `null` while none runs. */
export function getCurrentCollecting(): Collecting | null {
  return running;
}
