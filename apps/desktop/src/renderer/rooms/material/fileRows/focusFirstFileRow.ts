import { getFileRowId } from "./FileRow.tsx";

/**
 * Moves the focus to the box of the first of the given files that the list shows, or to the main area around the list
 * when it shows none of them. Call it once the list is drawn, where a step takes away the button that was pressed. The
 * list does not scroll.
 */
export function focusFirstFileRow(sourceIds: readonly string[]): void {
  const checkboxSelector = sourceIds
    .map((sourceId) => `#${CSS.escape(getFileRowId(sourceId))} input[type="checkbox"]`)
    .join(", ");
  const focusTarget =
    document.querySelector<HTMLElement>(checkboxSelector) ?? document.querySelector<HTMLElement>("main");
  focusTarget?.focus({ preventScroll: true });
}
