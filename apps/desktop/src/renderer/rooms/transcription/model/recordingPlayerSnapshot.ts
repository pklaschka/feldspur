/** What the playback of the open recording says about itself at one moment. */
/** What the player says about itself at one moment; a new object only when something changed. */
export interface RecordingPlayerSnapshot {
  /** The recording that is open. */
  sourceId: string;
  /** The current point of the playback (“Stelle”), in ms from the start of the file. */
  positionMediaMs: number;
  /**
   * Where the stretch heard up to `positionMediaMs` begins, in ms from the start of the file: the point the playback
   * was last sent to (`seek`, `skip`). Pausing and resuming do not begin a new stretch.
   */
  listeningStartMediaMs: number;
  /**
   * The point whose transcript line is the active one, in ms from the start of the file: `positionMediaMs`, except
   * during the second played again on resuming. Until the playback is back where it was paused, it stays that point, so
   * the mark does not jump to the line before and back.
   */
  activeMediaMs: number;
  /** Length of the recording in ms. */
  recordingDurationMs: number;
  isPlaying: boolean;
  /** While `isPlaying`: the picture still waits for another recording's sound, so that both start together. */
  isWarmingUp: boolean;
  /** Tempo: one of `PLAYBACK_RATES` (`transcriptionSettings.ts`). */
  playbackRate: number;
  /** The recording whose sound is heard; equal to `sourceId` for its own sound. */
  audioSourceId: string;
  /** False while the other recording's sound does not cover the point, so the own sound plays. */
  isAudioSourceCovering: boolean;
  status: RecordingPlayerStatus;
}

/** In which state the media element of a recording is. */
const RECORDING_PLAYER_STATUSES = {
  /** The media element is not ready yet; a `seek` is kept and applied once it is. */
  loading: true,
  /** It can play. */
  ready: true,
  /** The format cannot be played here. */
  unplayable: true,
  /** The original file is missing. */
  missing: true,
} as const satisfies Record<string, true>;

/** State of a recording's media element: a key of `RECORDING_PLAYER_STATUSES`. */
export type RecordingPlayerStatus = keyof typeof RECORDING_PLAYER_STATUSES;

/**
 * Whether playing or pausing has an effect at the moment: pausing always does, playing only once the media element is
 * ready.
 */
export function canTogglePlayback({
  isPlaying,
  status,
}: Pick<RecordingPlayerSnapshot, "isPlaying" | "status">): boolean {
  return isPlaying || status === "ready";
}
