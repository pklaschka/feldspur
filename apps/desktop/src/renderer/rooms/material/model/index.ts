/** Door of `model`: what can be done with a file in the room “Material”, as types and pure functions. */
export type { FileDialogRequest } from "./fileDialogRequest.ts";
export {
  canShowPicturePreview,
  findLightboxDialogKey,
  getChosenPhotoStack,
  getChosenSources,
  getIdsInRange,
  getKindToSwitchAllTo,
  getPages,
  getPhotosToStackOnto,
  getPredecessors,
  getSourcesByIds,
  isImage,
} from "./fileTasks.ts";
export {
  type DeviceGroup,
  findPlainDateStringShownByClock,
  getDeviceGroups,
  getDeviceTally,
  type ListedFile,
  splitFilesAtFold,
} from "./devices.ts";
export { countFilterMatches, type FilterId, FILTERS, getOfferedFilters, needsRelink } from "./filter.ts";
export { getRecordingsToChain, getRecordingsToSeparate, type RecordingsToChain } from "./recordingChain.ts";
export { getOpenWarnings, getOtherDatesWithPresentFiles, getReadingFraction } from "./importResult.ts";
