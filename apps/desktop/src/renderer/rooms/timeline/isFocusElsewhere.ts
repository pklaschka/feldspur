/**
 * Whether the focus rests on a control outside of an element: then the person works there, and what took minutes in
 * that element (measuring every file) must not pull the focus back when it ends. With the focus inside the element, or
 * on nothing, it may be handed on.
 *
 * @param containerElement The element that would move the focus; `null` while it is not in the page.
 */
export function isFocusElsewhere(containerElement: HTMLElement | null): boolean {
  const focusedElement = document.activeElement;
  if (focusedElement === null || focusedElement === document.body) return false;
  return !containerElement?.contains(focusedElement);
}
