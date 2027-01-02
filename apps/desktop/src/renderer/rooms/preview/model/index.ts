/** Door of `model`: what the room “Vorschau” works out about its montage and its addresses, as types and pure functions. */
export {
  getDecisionsTaskAddress,
  getDeviceClockSyncAddress,
  getEditAddress,
  getMaterialRoomAddress,
  getTimelineRoomAddress,
} from "./editAddress.ts";
export { getEmbeddedViewerSources, getLoadKey } from "./embeddedViewerLoad.ts";
export { getMontageMomentAt, type MontageMoment, type RunningOriginal } from "./montageMoment.ts";
export { getMontageMsAtPlainDateTimeMs } from "./montagePosition.ts";
export { getOverlayFrameAt } from "./overlayFrameAt.ts";
export {
  findSessionTranscriptEntryIndexAt,
  getViewAtPlainDateTimeMs,
  type RememberedPreviewView,
  toRememberedPreviewView,
  toViewerViewState,
} from "./rememberedPreviewView.ts";
export { findUncertainPlacements, type UncertainPlacements } from "./uncertainPlacements.ts";
