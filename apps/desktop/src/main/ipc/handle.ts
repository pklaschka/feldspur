/**
 * Registering IPC calls. All files in this folder use `handle` instead of `ipcMain.handle` so that errors reach the UI
 * one way: as a `FeldspurError` with code, module and channel (`packages/core/src/errors.ts`), not as a sentence in a
 * string.
 *
 * Electron passes on only the text of a thrown error. That is why every channel replies with an envelope (`IpcReply`);
 * the bridge (`apps/desktop/src/preload/preload.ts`) unpacks it.
 *
 * Every handler is typed by its channel (`CallArgs`, `CallReply` in `apps/desktop/src/shared/api/ipc.ts`): the
 * channel's key in `IPC` names the method of `FeldspurApi` the bridge sends on it, and the handler takes that method's
 * arguments and replies with what its promise holds. A field renamed in `shared/api/` thus fails the type check of
 * every handler that still builds the old reply.
 */
import { ipcMain } from "electron";
import { toFeldspurError, toWire } from "@feldspur/core/errors";
import { isCalledByOutdatedWindowPage } from "../window/outdated-window-page.ts";
import type { CallArgs, CallChannel, CallReply, IpcReply } from "../../shared/api.ts";

/** Like `ipcMain.handle`, with uniform error transport. Foreign errors count as unexpected (`bug`). */
export function handle<C extends CallChannel>(
  channel: C,
  handler: (event: Electron.IpcMainInvokeEvent, ...args: CallArgs<C>) => CallReply<C> | Promise<CallReply<C>>,
): void {
  ipcMain.handle(channel, async (event, ...args): Promise<IpcReply<CallReply<C>>> => {
    // Its page is about to go, and with it whoever waits for the answer.
    if (isCalledByOutdatedWindowPage()) return new Promise(() => {});
    try {
      // What arrives over IPC is untyped; the bridge sent it with the same `CallArgs<C>` (`call` in preload.ts).
      return { ok: true, value: await handler(event, ...(args as CallArgs<C>)) };
    } catch (thrown) {
      const error = toFeldspurError(thrown, "main/ipc");
      report(error, channel);
      return { ok: false, error: toWire(error, channel) };
    }
  });
}

/** Line for the development log. Input errors and busy operations are everyday and are not logged there. */
function report(error: ReturnType<typeof toFeldspurError>, channel: string): void {
  if (error.kind === "input" || error.kind === "busy") return;
  console.error(`[fehler] ${channel} ${error.origin} ${error.message}`);
  if (error.kind === "bug") console.error(error.stack);
}
