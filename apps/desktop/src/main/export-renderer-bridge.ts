/**
 * The one place where the main process asks the UI, not the other way round: an export needs overlays and stills from
 * PDFs, and only the UI draws them (the room “Ausgabe”, `src/renderer/rooms/output/`, built in stage 8 of #251). A
 * request goes out with a number (`askRenderer`); the reply comes back over `registerOverlayBridge`, and the
 * counterpart in the UI is `onOverlayRequest`/`onStillRequest` in `apps/desktop/src/preload/preload.ts`.
 */
import { ipcMain, type WebContents } from "electron";
import type { ImageRef, MontageFormat, OverlayFrame, OverlayHeader, OverlayRenderer } from "@feldspur/media";
import { IPC } from "../shared/api.ts";
import { createBugError, defineErrors, state, type ErrorsOf } from "@feldspur/core/errors";
import { toMilliseconds } from "@feldspur/core/time";

const E = defineErrors("main/export-renderer-bridge", {
  surfaceGone: state(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type ExportRendererBridgeErrors = ErrorsOf<typeof E>;

/** This many overlays go to the UI in one request. */
const OVERLAYS_PER_REQUEST = 60;
/** Sequence number by which a reply from the UI finds its request. */
let nextRequestId = 1;

/**
 * Requests to the UI (overlays, stills) still waiting for a reply. Each ends at the latest on cancel, timeout or when
 * the UI reloads or crashes (issue #137); otherwise the export would hang and block every further one until restart.
 */
const pendingRequests = new Map<number, { resolve: (value: unknown) => void; reject: (error: unknown) => void }>();
/** How long the UI may take for a chunk of overlays or a still, in minutes. */
const BRIDGE_TIMEOUT_MINUTES = 2;
/** The same as a duration. */
const BRIDGE_TIMEOUT_DURATION_MS = toMilliseconds({ minutes: BRIDGE_TIMEOUT_MINUTES });
/** Events of the UI's page after which no reply comes any more: it crashed, reloads or is gone. */
const RENDERER_GONE_EVENTS = ["render-process-gone", "did-start-loading", "destroyed"] as const;

/**
 * Send a request to the UI (`send` gets the number) and wait for its reply. The reply arrives in
 * `registerOverlayBridge`; the counterpart is `onOverlayRequest`/`onStillRequest` in
 * `apps/desktop/src/preload/preload.ts`. `expectedReply` names what is expected, for the error message.
 */
function askRenderer<T>(
  webContents: WebContents,
  signal: AbortSignal,
  expectedReply: string,
  send: (requestId: number) => void,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    if (webContents.isDestroyed()) return reject(E.surfaceGone());
    const requestId = nextRequestId++;
    const cleanUp = () => {
      pendingRequests.delete(requestId);
      clearTimeout(timeoutTimer);
      signal.removeEventListener("abort", onAbort);
      for (const eventName of RENDERER_GONE_EVENTS) webContents.off(eventName as "destroyed", onGone);
    };
    const fail = (error: unknown) => {
      cleanUp();
      reject(error);
    };
    const onAbort = () => fail(signal.reason);
    const onGone = () => fail(E.surfaceGone());
    const timeoutTimer = setTimeout(
      () =>
        fail(
          createBugError(
            "main/export-renderer-bridge",
            `The UI did not deliver ${expectedReply} within ${BRIDGE_TIMEOUT_MINUTES} minutes`,
          ),
        ),
      BRIDGE_TIMEOUT_DURATION_MS,
    );
    pendingRequests.set(requestId, {
      resolve: (value) => {
        cleanUp();
        resolve(value as T);
      },
      reject: fail,
    });
    signal.addEventListener("abort", onAbort, { once: true });
    for (const eventName of RENDERER_GONE_EVENTS) webContents.on(eventName as "destroyed", onGone);
    send(requestId);
  });
}

/** Has the UI draw an image section as JPEG (ffmpeg cannot read PDF pages). */
export function askRendererForStills(webContents: WebContents, signal: AbortSignal) {
  return (source: { id: string; fileName: string }, ref: ImageRef) =>
    askRenderer<Buffer | null>(webContents, signal, "a still", (requestId) =>
      webContents.send(IPC.stillRequest, requestId, ref, /\.pdf$/i.test(source.fileName)),
    );
}

/** Accept the UI's replies to `askRenderer`; registered once at startup (`ipc/export.ts`). */
export function registerOverlayBridge(): void {
  ipcMain.on(IPC.stillReply, (_event, requestId: number, jpeg: Uint8Array | null) => {
    pendingRequests.get(requestId)?.resolve(jpeg ? Buffer.from(jpeg) : null);
  });
  ipcMain.on(IPC.overlayReply, (_event, requestId: number, pngs: Uint8Array[], error: string | null) => {
    const pendingRequest = pendingRequests.get(requestId);
    if (!pendingRequest) return;
    if (error) pendingRequest.reject(createBugError("main/export-renderer-bridge", `Overlays: ${error}`));
    else pendingRequest.resolve(pngs.map((png) => Buffer.from(png)));
  });
}

/** Has the UI draw the overlays, in chunks so the IPC messages stay small. */
export function askRendererForOverlays(webContents: WebContents, signal: AbortSignal): OverlayRenderer {
  const askForChunk = (overlayHeader: OverlayHeader, frames: OverlayFrame[], format: MontageFormat) =>
    askRenderer<Buffer[]>(webContents, signal, "the overlays", (requestId) =>
      webContents.send(IPC.overlayRequest, requestId, overlayHeader, frames, format),
    );
  return async (overlayHeader, frames, format) => {
    const overlayPngs: Buffer[] = [];
    for (let chunkStart = 0; chunkStart < frames.length; chunkStart += OVERLAYS_PER_REQUEST) {
      const chunkFrames = frames.slice(chunkStart, chunkStart + OVERLAYS_PER_REQUEST);
      overlayPngs.push(...(await askForChunk(overlayHeader, chunkFrames, format)));
    }
    return overlayPngs;
  };
}
