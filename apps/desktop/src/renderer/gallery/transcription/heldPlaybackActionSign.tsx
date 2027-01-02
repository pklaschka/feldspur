/**
 * Holds the sign that a click on a video shows for a moment (`PlaybackActionSign`), so that a state of the gallery can
 * show it.
 */
import { useLayoutEffect, type ReactNode } from "react";

/** The sign of any video on the page. */
const PLAYBACK_ACTION_SIGN_SELECTOR = "[data-playback-action]";
/** The point of the sign's animation at which it is held: fully visible. */
const HELD_AT_DURATION_MS = 250;

/** Shows the state with the sign on a clicked video staying where it would fade. */
export function withHeldPlaybackActionSign(render: () => ReactNode): () => ReactNode {
  function HoldingSign() {
    // Syncs the animation of the sign (outside React) with the state: pauses it as soon as the sign is in the page,
    // before it could run or end.
    useLayoutEffect(() => {
      const signObserver = new MutationObserver(() => {
        for (const sign of document.querySelectorAll(PLAYBACK_ACTION_SIGN_SELECTOR))
          for (const signAnimation of sign.getAnimations()) {
            signAnimation.pause();
            signAnimation.currentTime = HELD_AT_DURATION_MS;
          }
      });
      signObserver.observe(document.body, { childList: true, subtree: true });
      return () => signObserver.disconnect();
    }, []);
    return render();
  }
  return () => <HoldingSign />;
}
