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

/** Why a video in the lightbox cannot be played. */
const VIDEO_LIGHTBOX_TROUBLE_KINDS = {
  /** The original is not at its place, as far as the project knows. */
  "original-missing": true,
  /** The file is at its place, but the browser cannot play it. */
  unplayable: true,
} as const satisfies Record<string, true>;

/** Why a video in the lightbox cannot be played: a key of `VIDEO_LIGHTBOX_TROUBLE_KINDS`. */
type VideoLightboxTroubleKind = keyof typeof VIDEO_LIGHTBOX_TROUBLE_KINDS;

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
  const [previousTroubleKind, setPreviousTroubleKind] = useState<VideoLightboxTroubleKind | null>(null);
  const troubleKind = getVideoLightboxTroubleKind({
    isInLightbox,
    videoLoadState,
    isOriginalMissing,
    previousTroubleKind,
  });
  // Remembers the trouble for the next rendering, which keeps it while the video loads once more. Set while rendering
  // (React's way to keep a value of the previous rendering) and not in an effect: it follows from the properties
  // alone, nothing outside React is synced, and React repeats the rendering at once, before anything is drawn.
  if (troubleKind !== previousTroubleKind) setPreviousTroubleKind(troubleKind);
  if (troubleKind === null) return null;
  return { isOriginalMissing: troubleKind === "original-missing", isRetrying: videoLoadState === "loading" };
}

/**
 * Why the video cannot be played at the moment, one case after the other.
 *
 * @param given.previousTroubleKind What the rendering before came to; `null` when it showed the video.
 * @returns `null` while the video itself (or its loading) is shown.
 */
function getVideoLightboxTroubleKind(given: {
  isInLightbox: boolean;
  videoLoadState: VideoLightboxLoadState;
  isOriginalMissing: boolean;
  previousTroubleKind: VideoLightboxTroubleKind | null;
}): VideoLightboxTroubleKind | null {
  const { videoLoadState, isOriginalMissing, previousTroubleKind } = given;
  // Closed, nothing is said, and what was said is forgotten.
  if (!given.isInLightbox) return null;
  // The video can be shown: the trouble is over.
  if (videoLoadState === "ready") return null;
  // It failed: the project knows whether its original is missing.
  if (videoLoadState === "unplayable" && isOriginalMissing) return "original-missing";
  if (videoLoadState === "unplayable") return "unplayable";
  // It is loading once more after a failure: what was said stays until the media element is ready.
  if (previousTroubleKind !== null) return previousTroubleKind;
  // It is loading for the first time, and its original is known to be missing: begin with the sentence.
  if (isOriginalMissing) return "original-missing";
  // It is loading for the first time, with nothing wrong so far.
  return null;
}
