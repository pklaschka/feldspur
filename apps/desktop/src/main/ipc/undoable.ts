/**
 * Registering IPC calls that change data: every call is an undo step and a row in the change log
 * (`packages/core/src/db/history.ts`). The files in this folder use this instead of `ipcMain.handle` as soon as a call
 * writes to the project.
 */
import type { ProjectStore } from "@feldspur/core";
import { handle } from "./handle.ts";
import { requireStore } from "../state.ts";
import { buildSessionView } from "../view.ts";

/**
 * IPC call that changes data, as one undo step. The view is built in the same step; that does no harm because it writes
 * nothing.
 */
export function handleUndoable<A extends unknown[], R>(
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

/** Like `handleUndoable`, for the most common form: the change names its session, the reply is its new view. */
export function handleUndoableView<A extends unknown[]>(
  channel: string,
  label: string | ((store: ProjectStore, ...args: A) => string),
  change: (store: ProjectStore, ...args: A) => string,
): void {
  handleUndoable(channel, label, (_event, ...args: A) => {
    const store = requireStore();
    return buildSessionView(store, change(store, ...args));
  });
}
