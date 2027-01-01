import { toMilliseconds } from "@feldspur/core/time";
import { useEffect, useRef, type MouseEvent } from "react";
import type { RecordingPlayer } from "../recordingPlayer/index.ts";

/** What `useVideoClickHandlers` gives the `<video>`. */
export interface VideoClickHandlers {
  onMouseDown: (event: MouseEvent) => void;
  onClick: (event: MouseEvent) => void;
  onDoubleClick: () => void;
}

/**
 * How long a click waits before it plays or pauses, so that a second press can still make it a double click. It only has
 * to cover the time from letting go to pressing again, not the whole double click, so it can be much shorter than the
 * system's double-click time (about 500 ms). `packages/media/src/viewer/runtime.ts` waits as long in the exported HTML
 * file.
 */
const SECOND_PRESS_WAIT_DURATION_MS = toMilliseconds({ milliseconds: 200 });

/**
 * Lets a single click play or pause and a double click do something else without touching the playback. The browser
 * reports two clicks before the double click; acting on the first at once would make the playback stutter. So the first
 * click waits for a moment, and the second press cancels it. Whether it is to play or to pause is settled by the
 * click, so a key that does the same while the click waits is not taken back by it. In a double click slower than the
 * wait, the first click has already played or paused, and the second one takes that back.
 *
 * @param player The player of the video.
 * @param onDoubleClick Called for a double click; the playback is then as it was before.
 */
export function useVideoClickHandlers(
  player: Pick<RecordingPlayer, "getSnapshot" | "togglePlayback">,
  onDoubleClick: () => void,
): VideoClickHandlers {
  const waitingClickTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const hasFirstClickToggledRef = useRef(false);
  // Syncs the timer (outside React) with the video on the page: once the video is gone, a waiting click does nothing.
  useEffect(() => () => clearTimeout(waitingClickTimerRef.current), []);
  return {
    onMouseDown: (event) => {
      if (isSecondClick(event)) clearTimeout(waitingClickTimerRef.current);
    },
    onClick: (event) => {
      if (isSecondClick(event)) {
        if (hasFirstClickToggledRef.current) player.togglePlayback();
        hasFirstClickToggledRef.current = false;
        return;
      }
      clearTimeout(waitingClickTimerRef.current);
      hasFirstClickToggledRef.current = false;
      const isToPlay = !player.getSnapshot().isPlaying;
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
 * Whether a press or click is the second one of a double click. The browser goes on counting quick clicks in `detail`,
 * and every two of them are a double click: the fourth is the second one of the next.
 */
function isSecondClick({ detail: clickCount }: MouseEvent): boolean {
  return clickCount > 0 && clickCount % 2 === 0;
}
