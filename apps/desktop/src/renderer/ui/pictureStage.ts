/**
 * Whether the dark stage of a `Lightbox` fills the window at the moment. The lightbox can be open in any room, and
 * what lies outside the page has to follow it (the color of the window behind the page, `shell`).
 */
import { useSyncExternalStore } from "react";

const shownStageListeners = new Set<() => void>();
/** How many lightboxes are open: one may open while the one before it is still closing. */
let shownStageCount = 0;

/** Whether a picture or video is in the lightbox, wherever in the app; draws the component anew when that changes. */
export function useIsPictureStageShown(): boolean {
  return useSyncExternalStore(subscribeToShownStages, () => shownStageCount > 0);
}

/**
 * Notes that a lightbox fills the window.
 *
 * @returns Notes that it does no longer; call it once.
 */
export function notePictureStageShown(): () => void {
  changeShownStageCount(1);
  return () => changeShownStageCount(-1);
}

function changeShownStageCount(addedStageCount: number): void {
  shownStageCount += addedStageCount;
  for (const listener of shownStageListeners) listener();
}

function subscribeToShownStages(listener: () => void): () => void {
  shownStageListeners.add(listener);
  return () => shownStageListeners.delete(listener);
}
