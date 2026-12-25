/**
 * Leaves the field that has the focus, so that what was typed there is saved before a key leads to another page. Many
 * fields save when they are left (dataset details, a session's name); React reports no leaving for a field that goes
 * with its page, so a key such as Ctrl+0 would otherwise drop the text. A click needs none of this: it moves the focus
 * itself. The window does the same before it closes (`platform/windowClosing.ts`).
 */
export function leaveFocusedField(): void {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
}
