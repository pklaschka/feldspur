import { useState, type FocusEvent, type KeyboardEvent } from "react";
import { OWN_ARROW_KEYS_PROPS } from "../../../commands/index.ts";
import { ITEM_ID_ATTRIBUTE } from "./TimelineItemButton.tsx";
import { findItemIdForKey, isItemMoveKey, type Track } from "./tracks.ts";

/**
 * The keyboard's way over the items of the tracks: Tab reaches one item only (the one focused last, else the
 * selected one, else the first), and the arrow keys, Home and End lead from it to the others (`findItemIdForKey`).
 *
 * @returns The id of the item Tab reaches, a function that focuses it, and the attributes (with the handlers) for the
 *   element that holds all tracks.
 */
export function useItemFocus(tracks: readonly Track[], selectedItemId: string | null) {
  const [focusedItemId, setFocusedItemId] = useState<string | null>(null);
  const isOnTracks = (itemId: string | null) =>
    tracks.some((track) => track.timelineItems.some((item) => item.id === itemId));
  const firstItemId = tracks.find((track) => track.timelineItems.length > 0)?.timelineItems[0]?.id ?? null;
  const tabStopItemId = [focusedItemId, selectedItemId].find(isOnTracks) ?? firstItemId;
  return {
    tabStopItemId,
    /** Puts the focus on the item Tab reaches: for when what held the focus on the axis is gone. */
    focusTabStop: () => {
      if (tabStopItemId) document.querySelector<HTMLElement>(getItemSelector(tabStopItemId))?.focus();
    },
    trackListProps: {
      // The arrow keys lead from item to item; the room's commands on them wait while the focus is on the tracks.
      ...OWN_ARROW_KEYS_PROPS,
      onFocus: (event: FocusEvent<HTMLElement>) => {
        // Focus on an anchor's mark leaves the item Tab reaches as it was.
        const itemId = event.target.getAttribute(ITEM_ID_ATTRIBUTE);
        if (itemId !== null) setFocusedItemId(itemId);
      },
      onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
        const fromItemId = (event.target as HTMLElement).getAttribute(ITEM_ID_ATTRIBUTE);
        const targetItemId = fromItemId && isItemMoveKey(event.key) && findItemIdForKey(tracks, fromItemId, event.key);
        if (!targetItemId) return;
        event.preventDefault();
        event.currentTarget.querySelector<HTMLElement>(getItemSelector(targetItemId))?.focus();
      },
    },
  };
}

/** The selector of an item's element on the axis. */
export function getItemSelector(itemId: string) {
  return `[${ITEM_ID_ATTRIBUTE}="${CSS.escape(itemId)}"]`;
}
