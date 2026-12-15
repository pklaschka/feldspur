/**
 * Registering IPC calls that change data: every call is an undo step and a row in the change log
 * (`packages/core/src/db/history.ts`). The files in this folder use this instead of `ipcMain.handle` as soon as a call
 * writes to the project.
 */
import type { ProjectStore } from "@feldspur/core";
import { handle } from "./handle.ts";
import { requireStore } from "../state.ts";
import { getSessionView } from "../view.ts";

/**
 * Register an IPC call that changes data, as one undo step with the label `label`. Whatever `handler` returns goes back
 * to the UI; if it builds a view as well, that happens in the same step, which does no harm because it writes nothing.
 */
export function handleUndoableChange<A extends unknown[], R>(
  channel: string,
  /** Label in the history; a function if it should name the affected source (read before the change). */
  label: string | ((store: ProjectStore, ...args: A) => string),
  handler: (event: Electron.IpcMainInvokeEvent, ...args: A) => R,
): void {
  handle(channel, (event, ...args) => {
    const store = requireStore();
    const text = typeof label === "string" ? label : label(store, ...(args as A));
    return store.history.record(text, () => handler(event, ...(args as A)));
  });
}

/**
 * Register an IPC call that changes one session, as one undo step: `change` returns the id of the changed session, and
 * the UI gets that session's new view as the reply (what `useSessionChangeMutation` in the renderer expects). The most common
 * form of `handleUndoableChange`.
 */
export function handleSessionChange<A extends unknown[]>(
  channel: string,
  label: string | ((store: ProjectStore, ...args: A) => string),
  change: (store: ProjectStore, ...args: A) => string,
): void {
  handleUndoableChange(channel, label, (_event, ...args: A) => {
    const store = requireStore();
    return getSessionView(store, change(store, ...args));
  });
}
