type SeekableMediaElement = Pick<HTMLMediaElement, "currentTime" | "seeking">;

/**
 * How far apart overlapping seeks are kept, in seconds: too little to see or hear, and lost when a position is rounded
 * to whole milliseconds.
 */
const OVERLAPPING_SEEK_SHIFT_SECONDS = 0.0001;

/** After this many overlapping seeks the shifts start over, so a position is off by less than a millisecond. */
const OVERLAPPING_SEEK_SHIFT_COUNT = 10;

/** How many seeks in a row each element got before the one under way had ended. */
const overlappingSeekCounts = new WeakMap<SeekableMediaElement, number>();

/**
 * Puts a media element at a point of its file. Use this instead of setting `currentTime`.
 *
 * Chromium can lose a seek that returns to a point it has just been sent to (F9, F8, F9, F8 in quick succession): the
 * element then stays at `seeking` and shows the old picture until the next seek. So from the second overlapping seek
 * on, each goes to a point of its own, a fraction of a millisecond after the one asked for.
 */
export function seekMediaElement(mediaElement: SeekableMediaElement, mediaSeconds: number): void {
  if (!mediaElement.seeking) {
    overlappingSeekCounts.delete(mediaElement);
    mediaElement.currentTime = mediaSeconds;
    return;
  }
  // `currentTime` already names the point it is on its way to.
  if (mediaElement.currentTime === mediaSeconds) return;
  const overlappingSeekCount = overlappingSeekCounts.get(mediaElement) ?? 0;
  overlappingSeekCounts.set(mediaElement, overlappingSeekCount + 1);
  const shiftSeconds = (overlappingSeekCount % OVERLAPPING_SEEK_SHIFT_COUNT) * OVERLAPPING_SEEK_SHIFT_SECONDS;
  mediaElement.currentTime = mediaSeconds + shiftSeconds;
}
