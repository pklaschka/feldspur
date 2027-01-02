import { toMilliseconds } from "@feldspur/core/time";
import { useEffect, useRef, type MouseEvent } from "react";
import type { PlaybackActionSignControl } from "../../../session/index.ts";
import { canTogglePlayback } from "../model/index.ts";
import type { RecordingPlayer } from "../recordingPlayer/index.ts";

/** The event handlers for the `<video>`. */
export interface VideoClickHandlers {
  onMouseDown: (event: MouseEvent) => void;
  onClick: (event: MouseEvent) => void;
  onDoubleClick: () => void;
}

/**
 * How long a click waits for a possible second press before it plays or pauses. This only has to cover the time between
 * releasing and pressing again, so it can be shorter than the system's double-click time (about 500 ms).
 * `packages/media/src/viewer/runtime.ts` uses the same delay in the exported HTML file.
 */
const SECOND_PRESS_WAIT_DURATION_MS = toMilliseconds({ milliseconds: 200 });

/**
 * Makes a click play or pause the video and a double click do something else, without affecting the playback. The
 * browser reports two clicks before a double click, and toggling the playback for each would make it stutter. So the
 * first click waits for a moment, and a second press cancels it.
 *
 * The click decides at once whether it will play or pause. If a key does the same while the click waits, the click has
 * nothing left to do and does not undo it. If the second press comes too late, the first click has already toggled the
 * playback, and the second click toggles it back.
 *
 * The sign on the video does not wait: it answers the first click at once, and the second press removes it. A click that
 * cannot do anything, because the recording is not ready to play yet, shows none.
 *
 * @param player The player of the video.
 * @param playbackActionSign Shows on the video whether the click plays or pauses it.
 * @param onDoubleClick Called for a double click; the playback state is then as it was before.
 */
export function useVideoClickHandlers(
  player: Pick<RecordingPlayer, "getSnapshot" | "togglePlayback">,
  playbackActionSign: Pick<PlaybackActionSignControl, "showSign" | "hideSign">,
  onDoubleClick: () => void,
): VideoClickHandlers {
  const waitingClickTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const hasFirstClickToggledRef = useRef(false);
  // Syncs the timer (outside React) with the component: once the video is removed, a waiting click is cancelled.
  useEffect(() => () => clearTimeout(waitingClickTimerRef.current), []);
  return {
    onMouseDown: (event) => {
      if (!isSecondClick(event)) return;
      clearTimeout(waitingClickTimerRef.current);
      playbackActionSign.hideSign();
    },
    onClick: (event) => {
      if (isSecondClick(event)) {
        if (hasFirstClickToggledRef.current) player.togglePlayback();
        hasFirstClickToggledRef.current = false;
        return;
      }
      clearTimeout(waitingClickTimerRef.current);
      hasFirstClickToggledRef.current = false;
      const snapshot = player.getSnapshot();
      if (!canTogglePlayback(snapshot)) return;
      const isToPlay = !snapshot.isPlaying;
      playbackActionSign.showSign(isToPlay ? "play" : "pause");
      waitingClickTimerRef.current = setTimeout(() => {
        if (player.getSnapshot().isPlaying === isToPlay) return;
        hasFirstClickToggledRef.current = true;
        player.togglePlayback();
      }, SECOND_PRESS_WAIT_DURATION_MS);
    },
    onDoubleClick,
  };
}

/**
 * Whether a press or click is the second one of a double click. `detail` keeps counting rapid clicks, so every even
 * count is one.
 */
function isSecondClick({ detail: clickCount }: MouseEvent): boolean {
  return clickCount > 0 && clickCount % 2 === 0;
}
