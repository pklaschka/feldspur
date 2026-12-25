/**
 * Whether the focus rests on a control outside of a part of the page: then the person works there, and what took
 * minutes in that part (measuring every file) must not pull the focus back when it ends. With the focus inside the
 * part, or on nothing, it may be handed on.
 *
 * @param part The part that would move the focus; `null` while it is not in the page.
 */
export function isFocusElsewhere(part: HTMLElement | null): boolean {
  const focusedElement = document.activeElement;
  if (focusedElement === null || focusedElement === document.body) return false;
  return !part?.contains(focusedElement);
}
