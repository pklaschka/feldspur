/**
 * The one place where the main process asks the UI, not the other way round: an export needs overlays and stills from
 * PDFs, and only the UI draws them (the room “Ausgabe”, `src/renderer/rooms/output/`, built in stage 8 of #251). A request goes out with a number
 * (`askRenderer`); the reply comes back over `registerOverlayBridge`, and the counterpart in the UI is
 * `onOverlayRequest`/`onStillRequest` in `apps/desktop/src/preload/preload.ts`.
 */
import { ipcMain, type WebContents } from "electron";
import type { ImageRef, MontageFormat, OverlayFrame, OverlayHeader, OverlayRenderer } from "@feldspur/media";
import { IPC } from "../shared/api.ts";
import { createBugError, defineErrors, state, type ErrorsOf } from "@feldspur/core/errors";

const E = defineErrors("main/export-renderer-bridge", {
  surfaceGone: state(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type ExportRendererBridgeErrors = ErrorsOf<typeof E>;

/** This many overlays go to the UI in one request. */
const CHUNK = 60;
/** Sequence number by which a reply from the UI finds its request. */
let nextId = 1;

/**
 * Requests to the UI (overlays, stills) still waiting for a reply. Each ends at the latest on cancel, timeout or when
 * the UI reloads or crashes (issue #137); otherwise the export would hang and block every further one until restart.
 */
const pending = new Map<number, { resolve: (value: unknown) => void; reject: (error: unknown) => void }>();
/** How long the UI may take for a chunk of overlays or a still. */
const BRIDGE_TIMEOUT_MS = 120_000;
const RENDERER_EVENTS = ["render-process-gone", "did-start-loading", "destroyed"] as const;

/**
 * Send a request to the UI (`send` gets the number) and wait for its reply. The reply arrives in
 * `registerOverlayBridge`; the counterpart is `onOverlayRequest`/`onStillRequest` in
 * `apps/desktop/src/preload/preload.ts`. `what` names what is expected, for the error message.
 */
function askRenderer<T>(
  webContents: WebContents,
  signal: AbortSignal,
  what: string,
  send: (id: number) => void,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    if (webContents.isDestroyed()) return reject(createRendererGoneError());
    const id = nextId++;
    const cleanUp = () => {
      pending.delete(id);
      clearTimeout(timer);
      signal.removeEventListener("abort", onAbort);
      for (const eventName of RENDERER_EVENTS) webContents.off(eventName as "destroyed", onGone);
    };
    const fail = (error: unknown) => {
      cleanUp();
      reject(error);
    };
    const onAbort = () => fail(signal.reason);
    const onGone = () => fail(createRendererGoneError());
    const timer = setTimeout(
      () =>
        fail(
          createBugError(
            "main/export-renderer-bridge",
            `The UI did not deliver ${what} within ${BRIDGE_TIMEOUT_MS / 60_000} minutes`,
          ),
        ),
      BRIDGE_TIMEOUT_MS,
    );
    pending.set(id, {
      resolve: (value) => {
        cleanUp();
        resolve(value as T);
      },
      reject: fail,
    });
    signal.addEventListener("abort", onAbort, { once: true });
    for (const eventName of RENDERER_EVENTS) webContents.on(eventName as "destroyed", onGone);
    send(id);
  });
}

function createRendererGoneError(): Error {
  return E.surfaceGone();
}

/** Has the UI draw an image section as JPEG (ffmpeg cannot read PDF pages). */
export function askRendererForStills(webContents: WebContents, signal: AbortSignal) {
  return (source: { id: string; fileName: string }, ref: ImageRef) =>
    askRenderer<Buffer | null>(webContents, signal, "a still", (id) =>
      webContents.send(IPC.stillRequest, id, ref, /\.pdf$/i.test(source.fileName)),
    );
}

/** Accept the UI's replies to `askRenderer`; registered once at startup (`ipc/export.ts`). */
export function registerOverlayBridge(): void {
  ipcMain.on(IPC.stillReply, (_event, id: number, jpeg: Uint8Array | null) => {
    pending.get(id)?.resolve(jpeg ? Buffer.from(jpeg) : null);
  });
  ipcMain.on(IPC.overlayReply, (_event, id: number, pngs: Uint8Array[], error: string | null) => {
    const waiting = pending.get(id);
    if (!waiting) return;
    if (error) waiting.reject(createBugError("main/export-renderer-bridge", `Overlays: ${error}`));
    else waiting.resolve(pngs.map((png) => Buffer.from(png)));
  });
}

/** Has the UI draw the overlays, in chunks so the IPC messages stay small. */
export function askRendererForOverlays(webContents: WebContents, signal: AbortSignal): OverlayRenderer {
  const ask = (overlayHeader: OverlayHeader, frames: OverlayFrame[], format: MontageFormat) =>
    askRenderer<Buffer[]>(webContents, signal, "the overlays", (id) =>
      webContents.send(IPC.overlayRequest, id, overlayHeader, frames, format),
    );
  return async (overlayHeader, frames, format) => {
    const out: Buffer[] = [];
    for (let chunkStart = 0; chunkStart < frames.length; chunkStart += CHUNK)
      out.push(...(await ask(overlayHeader, frames.slice(chunkStart, chunkStart + CHUNK), format)));
    return out;
  };
}
