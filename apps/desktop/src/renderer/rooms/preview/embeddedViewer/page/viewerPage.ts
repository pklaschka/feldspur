/**
 * What the modules of the page share about the viewer inside it: its handle, how to reach the room, and the lines of
 * the session transcript in its skeleton (`packages/media/src/viewer/html.ts`).
 */
import { SECOND_DURATION_MS } from "@feldspur/core/time";
import type { ViewerHandle } from "@feldspur/media/viewer-runtime";
import type { EmbeddedViewerToRoomMessage } from "../messages.ts";

/** Sends a message to the room. */
export type SendToRoom = (message: EmbeddedViewerToRoomMessage) => void;

/**
 * The handle the viewer's script hangs on its window (`runViewer`). Read by name: `window.feldspur` of the app is the
 * bridge to the main process and exists only in the app's own window; this is the frame's window and another thing.
 */
export const getViewerHandle = (frameWindow: Window): ViewerHandle =>
  Reflect.get(frameWindow, "feldspur") as unknown as ViewerHandle;

/**
 * The lines of the session transcript, one per `SessionTranscriptEntry`: `data-i` is the index in
 * `SessionPreview.sessionTranscriptEntryOrigins`, `data-m` the ms of the montage.
 */
export const SESSION_TRANSCRIPT_LINE_SELECTOR = "#scroll li.transcript-line";

/** The line of the session transcript an element belongs to; `null` outside the lines. */
export const findSessionTranscriptLine = (element: Element | null): HTMLElement | null =>
  element?.closest<HTMLElement>(SESSION_TRANSCRIPT_LINE_SELECTOR) ?? null;

/** The current line of the session transcript; `null` while there is none. */
export const findCurrentSessionTranscriptLine = (frameDocument: Document): HTMLElement | null =>
  frameDocument.querySelector<HTMLElement>(`${SESSION_TRANSCRIPT_LINE_SELECTOR}[aria-current="true"]`);

/** Position of a line in the montage, in seconds. */
export const getSessionTranscriptLinePositionSeconds = (sessionTranscriptLine: HTMLElement): number =>
  Number(sessionTranscriptLine.dataset.m) / SECOND_DURATION_MS;
