/**
 * The playback of the recording open in the room “Transkription”, outside React (the pattern of `TimelineViewport`:
 * `subscribe`, `getSnapshot`, commands as methods). This file holds what the room's parts know of it; the
 * implementation is `recordingMediaPlayer.ts`.
 */

/** What the player says about itself at one moment; a new object only when something changed. */
export interface RecordingPlayerSnapshot {
  /** The recording that is open. */
  sourceId: string;
  /** Where the playback stands (“Stelle”), in ms from the start of the file. */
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

/**
 * The playback of one open recording. The room holds one per open recording (`useRecordingPlayer`) and hands it to the
 * playback column, the lines and the notes. Whoever only needs “plays or not” reads it with `useSyncExternalStore` and
 * a selector on the snapshot, so 60 position reports a second redraw nothing; waveform and marks draw themselves from
 * `subscribe`.
 */
export interface RecordingPlayer {
  /** Calls `listener` after every change of the snapshot; returns what ends the subscription. */
  subscribe(listener: () => void): () => void;
  getSnapshot(): RecordingPlayerSnapshot;
  /** Hands over the `<video>` or `<audio>` element of the playback column, `null` as it goes. */
  attach(mediaElement: HTMLMediaElement | null): void;
  play(): void;
  pause(): void;
  /** Plays or pauses; resuming goes one second back first. */
  togglePlayback(): void;
  /** Goes to a point in ms from the start of the file, clamped to the recording; does not start playing. */
  seek(positionMediaMs: number): void;
  /** Moves by a signed duration in ms, clamped to the recording. */
  skip(deltaDurationMs: number): void;
  setPlaybackRate(playbackRate: number): void;
  /** Chooses whose sound is heard; the recording's own id for its own sound. */
  setAudioSource(audioSourceId: string): void;
  /**
   * Loads the media element once more after it could not be played (“Erneut laden”); nothing without a media element.
   */
  reload(): void;
  /**
   * Stops and lets go of the media element. A media element handed over later (`attach`) makes the player work again.
   */
  dispose(): void;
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
