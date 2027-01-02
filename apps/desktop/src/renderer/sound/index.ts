/**
 * Door of `sound`: how loud a recording plays, and how several media elements keep in step with one playhead. Free of
 * React and stores, because the page of the embedded viewer (`rooms/preview/embeddedViewer/page`) uses it too and may
 * load neither. See `README.md`.
 *
 * What `update` means, here and in everything that plays with these parts (`AxisSounds`, `AudioSourcePlayer`,
 * `MontageMediaElements`, `usePlayer`, `montagePreviewPlayer`): as in the main loop of a game, whoever moves the
 * playhead calls it again and again while the playback runs, with every frame the window draws or at least every
 * 100 ms, and passes in where the playhead is and what time it is. It compares that with what the media elements do and
 * changes only what is off by now: it starts, corrects, re-cues or stops them. It never waits, and calling it more
 * often does no harm. Where the playhead has to go along with the sound, `update` returns by how much to move it.
 * Before that, while the elements get ready to start together, the loop calls `updateWarmUp` instead, whose return
 * value says whether the warm-up is over.
 */
export { type CuableMediaElement, CuedMedia, type MediaTarget, StartLatency } from "./cuedMedia.ts";
export { type DriftCorrection, getCorrectedPlaybackRate, SOUND_CORRECTION } from "./driftCorrection.ts";
export { JointStart } from "./jointStart.ts";
export { LeadingMedia } from "./leadingMedia.ts";
export { seekMediaElement } from "./seekMediaElement.ts";
export {
  applyVolume,
  closeSharedAudioContext,
  createVolumeRouting,
  releaseVolume,
  setListeningGain,
  type VolumeRouting,
} from "./volumeRouting.ts";
