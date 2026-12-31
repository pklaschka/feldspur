/**
 * Whether the lightbox of a video (`VideoLightbox`) stands on the video or on the sentence that it cannot be
 * played, and how it keeps that sentence calm while the video is loaded once more.
 */
import { useState } from "react";

/** What stands on the stage in the place of a video that cannot be played. */
interface VideoLightboxTrouble {
  /** Whether the original is not at its place, as far as the project knows. */
  isOriginalMissing: boolean;
  /** Whether the video is being loaded once more behind the sentence. */
  isRetrying: boolean;
}

/** How far the media element of a video in the lightbox is. */
const VIDEO_LIGHTBOX_LOAD_STATES = {
  /** The browser has begun to load it and has not said yet whether it can play it. */
  loading: true,
  /** It knows the video and can show it. */
  ready: true,
  /** It cannot be played: the file is missing, or its format is none the browser plays. */
  unplayable: true,
} as const satisfies Record<string, true>;

/** How far the media element of a video in the lightbox is: a key of `VIDEO_LIGHTBOX_LOAD_STATES`. */
export type VideoLightboxLoadState = keyof typeof VIDEO_LIGHTBOX_LOAD_STATES;

/**
 * What to say in the place of the video, `null` while the video itself (or its loading) is shown. Once something was
 * said, it stays word for word until the media element is ready: “Erneut laden” for a file that is still missing fails
 * within a moment, and seek bar and buttons would flash up in between. A video whose original is known to be missing
 * begins with the sentence for the same reason.
 *
 * @param isInLightbox While not, nothing is said, and what was said is forgotten.
 */
export function useVideoLightboxTrouble(
  isInLightbox: boolean,
  videoLoadState: VideoLightboxLoadState,
  isOriginalMissing: boolean,
): VideoLightboxTrouble | null {
  // Whether the last trouble was a missing original; `null` while there is none.
  const [wasOriginalMissing, setWasOriginalMissing] = useState<boolean | null>(null);
  const isTroubleOriginalMissing =
    !isInLightbox || videoLoadState === "ready"
      ? null
      : videoLoadState === "unplayable"
        ? isOriginalMissing
        : (wasOriginalMissing ?? (isOriginalMissing || null));
  if (isTroubleOriginalMissing !== wasOriginalMissing) setWasOriginalMissing(isTroubleOriginalMissing);
  return isTroubleOriginalMissing === null
    ? null
    : { isOriginalMissing: isTroubleOriginalMissing, isRetrying: videoLoadState === "loading" };
}
