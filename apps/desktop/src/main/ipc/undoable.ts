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
export function undoable<A extends unknown[], R>(
  channel: string,
  /** Label in the history; a function if it should name the affected source (read before the change). */
  label: string | ((s: ProjectStore, ...args: A) => string),
  handler: (e: Electron.IpcMainInvokeEvent, ...args: A) => R,
): void {
  handle(channel, (e, ...args) => {
    const s = requireStore();
    const text = typeof label === "string" ? label : label(s, ...(args as A));
    return s.history.record(text, () => handler(e, ...(args as A)));
  });
}

/** Like `undoable`, for the most common form: the change names its session, the reply is its new view. */
export function undoableView<A extends unknown[]>(
  channel: string,
  label: string | ((s: ProjectStore, ...args: A) => string),
  change: (s: ProjectStore, ...args: A) => string,
): void {
  undoable(channel, label, (_e, ...args: A) => {
    const s = requireStore();
    return buildSessionView(s, change(s, ...args));
  });
}
