/**
 * How an item on the axis is found in the page. A file of the room's own, because the tracks and the sidebar of the
 * selected file both need it while they load.
 */

/** Marks an item's element with its id, so the arrow keys can find the element to focus. */
export const ITEM_ID_ATTRIBUTE = "data-item-id";

/** The selector of an item's element on the axis. */
export function getItemSelector(itemId: string) {
  return `[${ITEM_ID_ATTRIBUTE}="${CSS.escape(itemId)}"]`;
}
