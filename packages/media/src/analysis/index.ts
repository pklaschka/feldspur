/** Door of `analysis`: sound, waveforms and aligning recordings. */
export { ALIGN_FRAME_MS, findBestLag, type LagEstimate, refineAlignment, type RefineInput } from "./align.ts";
export {
  ANALYSIS_VERSION,
  type AnalyzeErrors,
  type AnalyzeOptions,
  type AnalyzeResult,
  analyzeSession,
  formatAppliedVolumeText,
  getKnownAppliedVolumes,
  getMontageEpisodes,
  getSessionAppliedVolumes,
  getSessionEpisodes,
  getVolumeLevels,
  measureMissingVolumeLevels,
  measureSource,
  type MontageEpisodes,
} from "./analyze.ts";
export {
  computeEnvelope,
  DB_FLOOR,
  detectIdle,
  detectTransients,
  type Envelope,
  ENVELOPE_RATE,
  estimateOffset,
  getAppliedVolumeFFmpegFilter,
  getOnsetStrength,
  getStoredPercentile,
  type IdleAnalysis,
  type IdleOptions,
  type LoudEvent,
  type MediaRange,
  type OffsetEstimate,
  type OffsetOptions,
  packEnvelope,
  type Transient,
  unpackEnvelope,
} from "./audio.ts";
export {
  type AnchorProposal,
  type AnchorSearch,
  type AnchorSearchIssue,
  type ProposeInput,
  type ProposeOptions,
  searchAnchors,
} from "./sync.ts";
export { getDrawnPeakSampleRate, getPeakSampleRate, type Peaks, readPeaks } from "./waveform.ts";
