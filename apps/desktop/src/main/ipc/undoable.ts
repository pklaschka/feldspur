/**
 * Registering IPC calls that change data: every call is an undo step and a row in the change log
 * (`packages/core/src/db/history.ts`). The files in this folder use this instead of `ipcMain.handle` as soon as a call
 * writes to the project. Like `handle`, both are typed by their channel against `FeldspurApi`.
 */
import type { ProjectStore } from "@feldspur/core";
import { handle, type CallArgs, type CallChannel, type CallReply } from "./handle.ts";
import { requireStore } from "../state.ts";
import { getSessionView } from "../view.ts";
import type { SessionView } from "../../shared/api.ts";

/**
 * Register an IPC call that changes data, as one undo step with the label `label`. Whatever `handler` returns goes back
 * to the UI; if it builds a view as well, that happens in the same step, which does no harm because it writes nothing.
 */
export function handleUndoableChange<C extends CallChannel>(
  channel: C,
  /** Label in the history; a function if it should name the affected source (read before the change). */
  label: string | ((store: ProjectStore, ...args: CallArgs<C>) => string),
  handler: (event: Electron.IpcMainInvokeEvent, ...args: CallArgs<C>) => CallReply<C>,
): void {
  handle(channel, (event, ...args) => {
    const store = requireStore();
    const text = typeof label === "string" ? label : label(store, ...args);
    return store.history.record(text, () => handler(event, ...args));
  });
}

/** A channel whose call replies with the new view of the changed session: its reply type takes a `SessionView`. */
type SessionChangeChannel = { [C in CallChannel]: SessionView extends CallReply<C> ? C : never }[CallChannel];

/**
 * Register an IPC call that changes one session, as one undo step: `change` returns the id of the changed session, and
 * the UI gets that session's new view as the reply (what `useSessionChangeMutation` in the renderer expects). The most common
 * form of `handleUndoableChange`.
 */
export function handleSessionChange<C extends SessionChangeChannel>(
  channel: C,
  label: string | ((store: ProjectStore, ...args: CallArgs<C>) => string),
  change: (store: ProjectStore, ...args: CallArgs<C>) => string,
): void {
  handleUndoableChange(channel, label, (_event, ...args) => {
    const store = requireStore();
    // `SessionChangeChannel` only admits channels whose reply takes a `SessionView`; TypeScript cannot see that
    // through the generic `C`, hence the assertion.
    return getSessionView(store, change(store, ...args)) as CallReply<C>;
  });
}
