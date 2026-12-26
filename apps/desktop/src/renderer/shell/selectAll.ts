/**
 * “Alles auswählen” (Cmd/Ctrl+A, and the entry in the menu “Bearbeiten”) acts only in a text field. Outside one, the
 * browser would select the whole page, and with it every name of a button and tab (Zuri's test, 20.12.2026). The
 * controls themselves cannot be selected (`user-select` in `styles/base.css`); this keeps the content that can be
 * selected (a path, a checksum, the citation) from being selected all at once by accident.
 */

/** Elements that take “Alles auswählen” for their own text. */
const TEXT_FIELD_SELECTOR = [
  // Boxes, choices, sliders and buttons are inputs too, but have no text of their own.
  "input:not([type='checkbox'], [type='radio'], [type='range'], [type='button'], [type='submit'], [type='reset'], [type='color'], [type='file'])",
  "textarea",
  "[contenteditable]:not([contenteditable='false'])",
].join(", ");

/**
 * Keeps “Alles auswählen” to text fields, for the whole window. Call once at the root.
 *
 * @returns Lets the window select everything again.
 */
export function keepSelectAllInFields(): () => void {
  document.addEventListener("selectstart", preventSelectAllOutsideFields, { capture: true });
  return () => document.removeEventListener("selectstart", preventSelectAllOutsideFields, { capture: true });
}

/**
 * A selection that begins at the page itself is “Alles auswählen”: a selection made with the pointer begins at the
 * text under it. Only in a text field is it left to the browser.
 */
function preventSelectAllOutsideFields(event: Event): void {
  const isWholePage = event.target === document.body || event.target === document.documentElement;
  if (isWholePage && !document.activeElement?.matches(TEXT_FIELD_SELECTOR)) event.preventDefault();
}
