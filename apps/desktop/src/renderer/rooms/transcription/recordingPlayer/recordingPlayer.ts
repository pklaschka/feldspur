/**
 * The playback of the recording open in the room “Transkription”, outside React (the pattern of `TimelineViewport`:
 * `subscribe`, `getSnapshot`, commands as methods). This file holds what the room's parts know of it; the
 * implementation is `recordingMediaPlayer.ts`.
 */
import type { RecordingPlayerSnapshot } from "../model/index.ts";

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
