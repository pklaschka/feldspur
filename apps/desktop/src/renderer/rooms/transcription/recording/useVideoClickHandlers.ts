import { toMilliseconds } from "@feldspur/core/time";
import { useEffect, useRef, type MouseEvent } from "react";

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

/** `MouseEvent.detail` of the second press and the second click of a double click. */
const SECOND_CLICK_COUNT = 2;

/**
 * Lets a single click play or pause and a double click do something else without touching the playback. The browser
 * reports two clicks before the double click; acting on the first at once would make the playback stutter. So the first
 * click waits for a moment, and the second press cancels it. In a double click slower than the wait, the first click has
 * already played or paused, and the second one takes that back.
 *
 * @param onTogglePlayback Plays or pauses.
 * @param onDoubleClick Called for a double click; the playback is then as it was before.
 */
export function useVideoClickHandlers(onTogglePlayback: () => void, onDoubleClick: () => void): VideoClickHandlers {
  const waitingClickTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const hasFirstClickToggledRef = useRef(false);
  // Syncs the timer (outside React) with the video on the page: once the video is gone, a waiting click does nothing.
  useEffect(() => () => clearTimeout(waitingClickTimerRef.current), []);
  return {
    onMouseDown: (event) => {
      if (event.detail === SECOND_CLICK_COUNT) clearTimeout(waitingClickTimerRef.current);
    },
    onClick: (event) => {
      if (event.detail === SECOND_CLICK_COUNT) {
        if (hasFirstClickToggledRef.current) onTogglePlayback();
        return;
      }
      clearTimeout(waitingClickTimerRef.current);
      hasFirstClickToggledRef.current = false;
      waitingClickTimerRef.current = setTimeout(() => {
        hasFirstClickToggledRef.current = true;
        onTogglePlayback();
      }, SECOND_PRESS_WAIT_DURATION_MS);
    },
    onDoubleClick,
  };
}
