import { getFileRowId } from "./FileRow.tsx";

/**
 * Moves the focus to the checkbox of the first of these files that is in the list, or to the main area if none is. Call
 * it after rendering when an action has removed the button that triggered it. Does not scroll the list.
 */
export function focusFirstFileRow(sourceIds: readonly string[]): void {
  const checkboxSelector = sourceIds
    .map((sourceId) => `#${CSS.escape(getFileRowId(sourceId))} input[type="checkbox"]`)
    .join(", ");
  const focusTarget =
    document.querySelector<HTMLElement>(checkboxSelector) ?? document.querySelector<HTMLElement>("main");
  focusTarget?.focus({ preventScroll: true });
}
