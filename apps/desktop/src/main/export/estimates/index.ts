/** Door of `estimates`: how big the montage video gets, how long an export takes and how much of it is left; learned on this computer. */
export { estimateMontageRenderDurationMs, learnMontageRenderDuration } from "./export-duration.ts";
export {
  estimateExportDurationMs,
  type ExportWorkload,
  getExportTimeProgress,
  getExportWeightMs,
  getExportWorkload,
} from "./export-workload.ts";
export { estimateMontageSize, getLearnedPictureSizeFactor, learnMontageSize } from "./montage-size.ts";
export { createRemainingDurationCountdown } from "./remaining-duration.ts";
