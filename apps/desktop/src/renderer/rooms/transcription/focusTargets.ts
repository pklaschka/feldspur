/**
 * The places of the room “Transkription” that another part of it sends the keyboard focus to, each by an attribute on
 * its element: so the room, the list and the lines find one another's fields without knowing their components.
 */

/**
 * Marks the text field of the row for new lines (`NewLineRow`): a printable character typed while no field has the
 * focus goes there (“Einfach lostippen”), and “fertig” on an edited line leads back to it.
 */
export const NEW_LINE_TEXT_FIELD_ATTRIBUTE = "data-new-line-text-field";

/** Marks the field “Im Transkript suchen” above the list on the left; `focusSearch` (Mod + F) leads to it. */
export const LIST_SEARCH_FIELD_ATTRIBUTE = "data-list-search-field";

/** Puts the keyboard focus on the element that carries `attribute`, if the room shows one. */
export function focusByAttribute(attribute: string): void {
  document.querySelector<HTMLElement>(`[${attribute}]`)?.focus();
}
