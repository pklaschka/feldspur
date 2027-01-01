/**
 * Addresses under which the UI may display and play originals.
 *
 * Part of the interface between UI and main process; overview in `apps/desktop/src/shared/api/index.ts`. Everything here must
 * be transferable via IPC (JSON-like data only).
 */

/**
 * Custom protocol through which the UI may display and play originals: read-only, only sources of the open project,
 * only image, PDF, audio and video files (`apps/desktop/src/main/material/media-response.ts`).
 */
export const MEDIA_SCHEME = "feldspur-media";

/**
 * Address of a source for `<img>`, `<audio>`, `<video>` and pdf.js.
 *
 * @param cacheBustingNumber Makes an address of its own of the same file (the main process ignores it): Chromium keeps
 *   for minutes what it has read of a video under its address, and plays that even when the file has gone. Under a new
 *   number it reads the file from the disk. Without it, always the same address.
 */
export function getMediaUrl(sourceId: string, cacheBustingNumber?: number) {
  const url = `${MEDIA_SCHEME}://source/${encodeURIComponent(sourceId)}`;
  return cacheBustingNumber === undefined ? url : `${url}?cacheBustingNumber=${cacheBustingNumber}`;
}
