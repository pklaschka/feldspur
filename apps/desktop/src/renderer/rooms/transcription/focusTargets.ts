/**
 * The places of the room “Transkription” that another part of it sends the keyboard focus to, each by an attribute on
 * its element: so the room, the list and the lines find one another's fields without knowing their components.
 */

/**
 * Marks the text field of the row for new lines (`NewTranscriptLineRow`): a printable character typed while no field
 * has the focus goes there (“Einfach lostippen”), and “fertig” on an edited line leads back to it.
 */
export const NEW_TRANSCRIPT_LINE_TEXT_FIELD_ATTRIBUTE = "data-new-transcript-line-text-field";

/** Marks the field “Im Transkript suchen” above the list on the left; `focusSearch` (Mod + F) leads to it. */
export const LIST_SEARCH_FIELD_ATTRIBUTE = "data-list-search-field";

/**
 * Marks the text of each own line in the list by the line's id: the focus goes there after the line before was deleted,
 * and to the first line of an import.
 */
export const TRANSCRIPT_LINE_TEXT_ATTRIBUTE = "data-transcript-line-text";

/**
 * Puts the keyboard focus on the element that carries `attribute`, if the room shows one.
 *
 * @param value The value the attribute must have, such as a line's id; without it any element with the attribute.
 */
export function focusByAttribute(attribute: string, value?: string): void {
  const selector = value === undefined ? `[${attribute}]` : `[${attribute}="${CSS.escape(value)}"]`;
  document.querySelector<HTMLElement>(selector)?.focus();
}
