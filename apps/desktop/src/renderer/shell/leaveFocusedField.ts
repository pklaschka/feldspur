/**
 * Leaves the field that has the focus, so that what was typed there is saved before a key leads to another page. Many
 * fields save when they are left (dataset details, a session's name); React reports no leaving for a field that goes
 * with its page, so a key such as Ctrl+0 would otherwise drop the text. A click needs none of this: it moves the focus
 * itself. The window does the same before it closes (`platform/windowClosing.ts`).
 *
 * @returns To be called once the key has led where it leads: gives the focus back to what held it, if that is still in
 *   the page and nothing else has taken the focus. So the key of the place that is open already leaves the focus where
 *   it was, instead of dropping it to the top of the window.
 */
export function leaveFocusedField(): () => void {
  const focusedElement = document.activeElement;
  if (!(focusedElement instanceof HTMLElement)) return () => {};
  focusedElement.blur();
  return () => {
    const isFocusOnNothing = document.activeElement === null || document.activeElement === document.body;
    if (isFocusOnNothing && focusedElement.isConnected) focusedElement.focus();
  };
}
