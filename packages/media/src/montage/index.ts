/** Door of `montage`: the montage with its shots, layout and video. */
export { createMontageFcpxml, type FcpxmlOptions } from "./fcpxml.ts";
export {
  type AudioMixSetting,
  type Box,
  DEFAULT_FORMAT,
  formatText,
  FRAME_RATES,
  getMontageLayout,
  getVideoTiles,
  getWidthFor,
  MAX_TILES,
  MONTAGE_QUALITIES,
  type MontageFormat,
  type MontageLayout,
  type MontageQuality,
  RESOLUTIONS,
  toValidMontageFormat,
} from "./layout.ts";
export { findVideoEncoder, pickEncoder } from "./montage-encoder.ts";
export { getMontageId, getTextBlock, toFrameAsInMontageId } from "./montage-id.ts";
export { MONTAGE_MODE_EXPLANATIONS } from "./montage-mode-explanation.ts";
export {
  getMontagePreview,
  type MontagePreview,
  type MontagePreviewMedia,
  type MontagePreviewShot,
} from "./montage-preview.ts";
export { getMontageRenderWorkMs } from "./montage-render-work.ts";
export {
  type DeviceTrack,
  getDeviceTracks,
  getFrameDurationMs,
  type MediaRef,
  type MontageShot,
  type MontageShotKind,
  planShots,
} from "./montage-shots.ts";
export {
  DEVICE_TRACK_KBPS,
  estimateMontageBytes,
  estimateMontageBytesPerHour,
  getPictureScale,
  MIX_KBPS,
} from "./montage-size.ts";
export {
  formatChapterFile,
  formatMixTrackTitle,
  getOverlayHeader,
  LOOK_VERSION,
  type MontagePosition,
  type MontageResult,
  type MontageVideoOptions,
  type OverlayFrame,
  type OverlayHeader,
  type OverlayMedia,
  type OverlayRenderer,
  planMontageAudioTracks,
  pruneMontageCache,
  renderMontage,
} from "./montage-video.ts";
export { findMontageOmission, formatMontageOmission, getClampedMontageMs } from "./recording-in-montage.ts";
export { canRenderStill, getJpegSize, renderStill, type Still, type StillsErrors } from "./stills.ts";
