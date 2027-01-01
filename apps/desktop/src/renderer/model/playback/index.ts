/** Door of `playback`: which recordings sound when, whose sound can be chosen, how loud they are, and the shots of a montage. */
export { getAudioSourceCandidatesOfSession, getCandidateSources, isAudioSourceAvailable } from "./audioSources.ts";
export { type Envelope, getEnvelopePartShape, getEnvelopeShape, getLoudnessValueAt } from "./envelope.ts";
export { findShotIndexAt, getMontagePreviewMediaBySourceId } from "./montageShots.ts";
export {
  findRecordingRange,
  findRecordingsAt,
  findRecordingsNear,
  getAppliedVolumeOfSource,
  getMediaSecondsAt,
  getPlayableRecordings,
  isRecordingCovering,
  type PlayableRecording,
  type RecordingRange,
} from "./playableRecordings.ts";
