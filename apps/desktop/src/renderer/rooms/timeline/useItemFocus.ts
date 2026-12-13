import { useState, type FocusEvent, type KeyboardEvent } from "react";
import { ITEM_ID_ATTRIBUTE } from "./TimelineItemButton.tsx";
import { findItemIdForKey, isItemMoveKey, type Track } from "./tracks.ts";

/**
 * The keyboard's way over the items of the tracks: Tab reaches one item only (the one focused last, else the
 * selected one, else the first), and the arrow keys, Home and End lead from it to the others (`findItemIdForKey`).
 *
 * @returns The id of the item Tab reaches, and the handlers for the element that holds all tracks.
 */
export function useItemFocus(tracks: readonly Track[], selectedItemId: string | null) {
  const [focusedItemId, setFocusedItemId] = useState<string | null>(null);
  const isOnTracks = (itemId: string | null) =>
    tracks.some((track) => track.timelineItems.some((item) => item.id === itemId));
  const firstItemId = tracks.find((track) => track.timelineItems.length > 0)?.timelineItems[0]?.id ?? null;
  return {
    tabStopItemId: [focusedItemId, selectedItemId].find(isOnTracks) ?? firstItemId,
    onFocus: (event: FocusEvent<HTMLElement>) => setFocusedItemId(event.target.getAttribute(ITEM_ID_ATTRIBUTE)),
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      const fromItemId = (event.target as HTMLElement).getAttribute(ITEM_ID_ATTRIBUTE);
      const targetItemId = fromItemId && isItemMoveKey(event.key) && findItemIdForKey(tracks, fromItemId, event.key);
      if (!targetItemId) return;
      event.preventDefault();
      const selector = `[${ITEM_ID_ATTRIBUTE}="${CSS.escape(targetItemId)}"]`;
      event.currentTarget.querySelector<HTMLElement>(selector)?.focus();
    },
  };
}
