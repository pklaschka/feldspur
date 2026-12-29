/**
 * Door for keeping several media elements in step with one playhead. Free of React and stores, because the page of the
 * embedded viewer (`rooms/preview/embeddedViewer/page`) uses it too and may load neither. See `../README.md`.
 */
export { CuedMedia, StartLatency, type CuableMediaElement, type MediaTarget } from "./cuedMedia.ts";
export { getCorrectedPlaybackRate, SOUND_CORRECTION, type DriftCorrection } from "./driftCorrection.ts";
export { JointStart } from "./jointStart.ts";
export { LeadingMedia } from "./leadingMedia.ts";
