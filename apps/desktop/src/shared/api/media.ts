/**
 * Addresses under which the UI may display and play originals.
 *
 * Part of the interface between UI and main process; overview in `apps/desktop/src/shared/api.ts`. Everything here must
 * be transferable via IPC (JSON-like data only).
 */

/**
 * Custom protocol through which the UI may display and play originals: read-only, only sources of the open project,
 * only image, PDF, audio and video files (`apps/desktop/src/main/media-response.ts`).
 */
export const MEDIA_SCHEME = "feldspur-media";

/** Address of a source for `<img>`, `<audio>`, `<video>` and pdf.js. */
export function getMediaUrl(sourceId: string) {
  return `${MEDIA_SCHEME}://source/${encodeURIComponent(sourceId)}`;
}
