/** Door of `time-evidence`: anchors, device clocks, typed times and decisions. */
export {
  addManualAnchor,
  type AnchorsErrors,
  confirmAnchors,
  findProposalsToConfirm,
  replaceAnchor,
} from "./anchors.ts";
export {
  clearDeviceChecks,
  confirmPlacement,
  decideMany,
  decidePlacement,
  type DecisionsErrors,
  dropChecks,
} from "./decisions.ts";
export {
  type DeviceClockErrors,
  setDeviceDateShift,
  setDeviceOffsetByHand,
  setDeviceStampMeaning,
} from "./device-clock.ts";
export { formatEvidenceKindHolds, getEvidenceKindName } from "./evidence-kind-text.ts";
export { changeWithDateFromMaterial, updateSessionDateFromMaterial } from "./material-date.ts";
export { listTimeEvidencesWithUnknownDate, listTypedTimes, moveTypedTimesByDays } from "./typed-time-moves.ts";
export {
  getSessionPlacedFiles,
  getSessionPlainDateTimeRange,
  parseMediaPosition,
  parsePlainTimeStringNear,
  type TypedTimesErrors,
} from "./typed-times.ts";
