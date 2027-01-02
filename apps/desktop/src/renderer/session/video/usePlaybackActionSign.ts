import { useState } from "react";
import type { PlaybackAction, ShownPlaybackActionSign } from "./PlaybackActionSign.tsx";

/** What shows and hides the sign of a video (`PlaybackActionSign`). */
export interface PlaybackActionSignControl {
  /** What to hand to `PlaybackActionSign`; `null` while there is no sign. */
  shownSign: ShownPlaybackActionSign | null;
  /** Shows the sign at once, in place of one that has not faded yet. */
  showSign: (playbackAction: PlaybackAction) => void;
  /** Removes the sign at once, as when the click turns out to be the first half of a double click. */
  hideSign: () => void;
}

/** Holds which sign a video shows after a click on it. Call it in the component that renders the `<video>`. */
export function usePlaybackActionSign(): PlaybackActionSignControl {
  const [shownSign, setShownSign] = useState<ShownPlaybackActionSign | null>(null);
  return {
    shownSign,
    showSign: (playbackAction) =>
      setShownSign((previousSign) => ({ playbackAction, signNumber: (previousSign?.signNumber ?? 0) + 1 })),
    hideSign: () => setShownSign(null),
  };
}
