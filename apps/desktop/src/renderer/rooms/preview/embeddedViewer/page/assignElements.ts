import { SECOND_DURATION_MS } from "@feldspur/core/time";
import type { RunningOriginal } from "../../model/index.ts";

/**
 * Gives each running original a media element: the one that plays it already, else a free one, so an original that runs
 * on from one shot to the next is not loaded again. Where two elements hold the same original (one plays it, the other
 * waits at its place in the next shot), it gets the one whose position is nearer to where it should be.
 *
 * @param mediaElements The elements there are; where they are not enough, new ones are added to them.
 * @param createElement Makes a new element.
 * @param takenElements Elements that are not to be used.
 */
export function assignElements<MediaElement extends HTMLMediaElement>(
  mediaElements: MediaElement[],
  runningOriginals: readonly RunningOriginal[],
  createElement: () => MediaElement,
  takenElements: ReadonlySet<HTMLMediaElement> = new Set(),
): Map<RunningOriginal, MediaElement> {
  const mediaElementByOriginal = new Map<RunningOriginal, MediaElement>();
  const freeElements = new Set(mediaElements.filter((mediaElement) => !takenElements.has(mediaElement)));
  const assign = (runningOriginal: RunningOriginal, mediaElement: MediaElement) => {
    mediaElementByOriginal.set(runningOriginal, mediaElement);
    freeElements.delete(mediaElement);
  };
  for (const runningOriginal of runningOriginals) {
    const nearestElement = findNearestElement([...freeElements], runningOriginal);
    if (nearestElement) assign(runningOriginal, nearestElement);
  }
  for (const runningOriginal of runningOriginals) {
    if (mediaElementByOriginal.has(runningOriginal)) continue;
    // One that holds nothing, before one that may still be of use.
    const freeElement =
      [...freeElements].find((mediaElement) => !mediaElement.dataset.sourceId) ?? [...freeElements][0];
    if (freeElement) {
      assign(runningOriginal, freeElement);
      continue;
    }
    const newElement = createElement();
    mediaElements.push(newElement);
    assign(runningOriginal, newElement);
  }
  return mediaElementByOriginal;
}

/** Of the elements that hold an original, the one nearest to where it is to be. */
function findNearestElement<MediaElement extends HTMLMediaElement>(
  mediaElements: readonly MediaElement[],
  { sourceId, atMediaMs }: RunningOriginal,
): MediaElement | undefined {
  const getDistanceSeconds = (mediaElement: MediaElement) =>
    Math.abs(mediaElement.currentTime - atMediaMs / SECOND_DURATION_MS);
  return mediaElements
    .filter((mediaElement) => mediaElement.dataset.sourceId === sourceId)
    .toSorted((a, b) => getDistanceSeconds(a) - getDistanceSeconds(b))[0];
}
