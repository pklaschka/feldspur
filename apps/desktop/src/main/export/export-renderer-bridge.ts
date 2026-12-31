/**
 * The one place where the main process asks the UI, not the other way round: an export needs overlays and pictures from
 * PDFs, and only the UI draws them. A request goes out with a number (`askRenderer`); the reply comes back over
 * `registerOverlayBridge`, and the counterpart in the UI is `onOverlayRequest`/`onImageRefJPEGRequest` in
 * `apps/desktop/src/preload/preload.ts`.
 */
import { ipcMain, type WebContents } from "electron";
import type { ImageRef, MontageFormat, OverlayFrame, OverlayHeader, OverlayRenderer } from "@feldspur/media";
import { IPC } from "../../shared/api/index.ts";
import { createBugError, defineErrors, defineStateError, type ErrorsOf } from "@feldspur/core/errors";
import { toMilliseconds } from "@feldspur/core/time";

const E = defineErrors("main/export-renderer-bridge", {
  surfaceGone: defineStateError(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type ExportRendererBridgeErrors = ErrorsOf<typeof E>;

/** This many overlays go to the UI in one request. */
const OVERLAYS_PER_REQUEST = 60;

/**
 * Requests to the UI (overlays, pictures) still waiting for a reply. Each ends at the latest on cancel, timeout or when
 * the UI reloads or crashes (issue #137); otherwise the export would hang and block every further one until restart.
 */
const pendingRequests = new Map<number, { resolve: (value: unknown) => void; reject: (error: unknown) => void }>();
/** How long the UI may take for a chunk of overlays or a picture, in minutes. */
const BRIDGE_TIMEOUT_MINUTES = 2;
/** The same as a duration. */
const BRIDGE_TIMEOUT_DURATION_MS = toMilliseconds({ minutes: BRIDGE_TIMEOUT_MINUTES });
/** How long a page that was just loaded anew may take for a picture before it is asked again: it may not listen yet. */
const RELOADED_PAGE_TIMEOUT_DURATION_MS = toMilliseconds({ seconds: 10 });

/** Pages that went away, per window: each entry counts how often its page crashed, was reloaded or closed. */
const goneWindowPageCounts = new WeakMap<WebContents, number>();
/** Told when the page of a window goes away: whatever was asked of it gets no reply any more. */
const windowPageGoneListeners = new Set<(webContents: WebContents) => void>();

/** Sequence number by which a reply from the UI finds its request. */
let nextRequestId = 1;

/**
 * Has the UI draw an image section as JPEG (ffmpeg cannot read PDF pages). A page that is loaded anew meanwhile is
 * asked again: an export without montage video goes on through a reload and must not lose a picture to it.
 */
export function askRendererForImageRefJPEGs(webContents: WebContents, abortSignal: AbortSignal) {
  const askForImageRefJPEG = (source: { fileName: string }, imageRef: ImageRef, timeoutDurationMs?: number) =>
    askRenderer<Buffer | null>(
      webContents,
      abortSignal,
      "a picture",
      (requestId) => webContents.send(IPC.imageRefJPEGRequest, requestId, imageRef, /\.pdf$/i.test(source.fileName)),
      timeoutDurationMs,
    );
  return async (source: { id: string; fileName: string }, imageRef: ImageRef): Promise<Buffer | null> => {
    const goneCountBefore = watchWindowPage(webContents);
    const hasPageGone = () => watchWindowPage(webContents) !== goneCountBefore;
    const startedEpochMs = Date.now();
    for (;;) {
      try {
        return await askForImageRefJPEG(
          source,
          imageRef,
          hasPageGone() ? RELOADED_PAGE_TIMEOUT_DURATION_MS : undefined,
        );
      } catch (error) {
        const isTooLate = Date.now() - startedEpochMs > BRIDGE_TIMEOUT_DURATION_MS;
        if (abortSignal.aborted || webContents.isDestroyed() || !hasPageGone() || isTooLate) throw error;
      }
    }
  };
}

/** Accept the UI's replies to `askRenderer`; registered once at startup (`ipc/export.ts`). */
export function registerOverlayBridge(): void {
  ipcMain.on(IPC.imageRefJPEGReply, (_event, requestId: number, jpeg: Uint8Array | null) => {
    pendingRequests.get(requestId)?.resolve(jpeg ? Buffer.from(jpeg) : null);
  });
  ipcMain.on(IPC.overlayReply, (_event, requestId: number, pngs: Uint8Array[], error: string | null) => {
    const pendingRequest = pendingRequests.get(requestId);
    if (!pendingRequest) return;
    if (error) pendingRequest.reject(createBugError("main/export-renderer-bridge", `Overlays: ${error}`));
    else pendingRequest.resolve(pngs.map((png) => Buffer.from(png)));
  });
}

/**
 * Has the UI draw the overlays, in chunks so the IPC messages stay small. Once the page has gone away, the montage
 * video ends with `surfaceGone`, also if nothing was asked of it at that moment: a page that has just been loaded anew
 * may not listen yet, and the request would wait for nothing.
 */
export function askRendererForOverlays(webContents: WebContents, abortSignal: AbortSignal): OverlayRenderer {
  const askForChunk = (overlayHeader: OverlayHeader, frames: OverlayFrame[], format: MontageFormat) =>
    askRenderer<Buffer[]>(webContents, abortSignal, "the overlays", (requestId) =>
      webContents.send(IPC.overlayRequest, requestId, overlayHeader, frames, format),
    );
  const goneCountBefore = watchWindowPage(webContents);
  return async (overlayHeader, frames, format) => {
    const overlayPngs: Buffer[] = [];
    for (let chunkStart = 0; chunkStart < frames.length; chunkStart += OVERLAYS_PER_REQUEST) {
      if (watchWindowPage(webContents) !== goneCountBefore) throw E.surfaceGone();
      const chunkFrames = frames.slice(chunkStart, chunkStart + OVERLAYS_PER_REQUEST);
      overlayPngs.push(...(await askForChunk(overlayHeader, chunkFrames, format)));
    }
    return overlayPngs;
  };
}

/**
 * Send a request to the UI (`send` gets the number) and wait for its reply. The reply arrives in
 * `registerOverlayBridge`; the counterpart is `onOverlayRequest`/`onImageRefJPEGRequest` in
 * `apps/desktop/src/preload/preload.ts`.
 *
 * @param expectedReply Names what is expected, for the error message.
 * @param timeoutDurationMs How long the UI may take.
 * @throws `surfaceGone` when the page goes away before it replied.
 */
function askRenderer<T>(
  webContents: WebContents,
  abortSignal: AbortSignal,
  expectedReply: string,
  send: (requestId: number) => void,
  timeoutDurationMs = BRIDGE_TIMEOUT_DURATION_MS,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    if (abortSignal.aborted) return reject(abortSignal.reason);
    if (webContents.isDestroyed()) return reject(E.surfaceGone());
    watchWindowPage(webContents);
    const requestId = nextRequestId++;
    const cleanUp = () => {
      pendingRequests.delete(requestId);
      clearTimeout(timeoutTimer);
      abortSignal.removeEventListener("abort", onAbort);
      windowPageGoneListeners.delete(onGone);
    };
    const fail = (error: unknown) => {
      cleanUp();
      reject(error);
    };
    const onAbort = () => fail(abortSignal.reason);
    const onGone = (goneWebContents: WebContents) => {
      if (goneWebContents === webContents) fail(E.surfaceGone());
    };
    const timeoutTimer = setTimeout(
      () =>
        fail(
          createBugError(
            "main/export-renderer-bridge",
            `The UI did not deliver ${expectedReply} within ${timeoutDurationMs / 1000} seconds`,
          ),
        ),
      timeoutDurationMs,
    );
    pendingRequests.set(requestId, {
      resolve: (value) => {
        cleanUp();
        resolve(value as T);
      },
      reject: fail,
    });
    abortSignal.addEventListener("abort", onAbort, { once: true });
    windowPageGoneListeners.add(onGone);
    send(requestId);
  });
}

/**
 * Starts watching the page of a window, once per window. Only a new document in the window itself counts: a frame that
 * loads (the viewer in the room “Vorschau”) or a new address in the same document leaves the UI as it is.
 *
 * @returns How often its page has gone away since the watching began.
 */
function watchWindowPage(webContents: WebContents): number {
  const goneCount = goneWindowPageCounts.get(webContents);
  if (goneCount !== undefined) return goneCount;
  const noteGone = () => {
    goneWindowPageCounts.set(webContents, (goneWindowPageCounts.get(webContents) ?? 0) + 1);
    for (const listener of windowPageGoneListeners) listener(webContents);
  };
  goneWindowPageCounts.set(webContents, 0);
  webContents.on("render-process-gone", noteGone);
  webContents.on("destroyed", noteGone);
  webContents.on("did-start-navigation", ({ isMainFrame, isSameDocument }) => {
    if (isMainFrame && !isSameDocument) noteGone();
  });
  return 0;
}
