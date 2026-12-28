/**
 * What the large view of a video (`LargeVideoLightbox`) needs from the playback of the room it stands in. The rooms
 * play differently (the time axis moves a playhead through the session, the transcription plays one recording), so
 * each hands over its playback in this form.
 */
import { SECOND_DURATION_MS } from "@feldspur/core/time";
import { useSyncExternalStore } from "react";

/**
 * The playback of the recording shown large, outside React: it reports changes and goes where the strip leads. Playing
 * and skipping are commands of the room (`LargeVideoPlaybackCommands`).
 */
export interface LargeVideoPlayback {
  /** Calls `listener` after every change of the snapshot; returns what ends the subscription. */
  subscribe(listener: () => void): () => void;
  getSnapshot(): LargeVideoPlaybackSnapshot;
  /** Goes to a point in ms from the start of the file; the playback clamps it to the recording. */
  seek(positionMediaMs: number): void;
}

/** Where the playback of a recording stands at one moment. */
interface LargeVideoPlaybackSnapshot {
  /** The point of the recording the playback stands at (“Stelle”), in ms from the start of the file. */
  positionMediaMs: number;
  isPlaying: boolean;
}

/** Whether the playback plays; the component is drawn anew only when that changes. */
export function useIsLargeVideoPlaying(playback: LargeVideoPlayback): boolean {
  return useSyncExternalStore(playback.subscribe, () => playback.getSnapshot().isPlaying);
}

/**
 * The point the playback stands at, in whole seconds from the start of the file: for words and values that need not
 * follow each of the 60 position reports a second.
 */
export function useLargeVideoPositionMediaSeconds(playback: LargeVideoPlayback): number {
  return useSyncExternalStore(playback.subscribe, () =>
    Math.floor(playback.getSnapshot().positionMediaMs / SECOND_DURATION_MS),
  );
}
