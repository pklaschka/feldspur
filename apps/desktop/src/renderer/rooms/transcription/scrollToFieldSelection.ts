/**
 * Brings the selected words of a text field into view, also where the field is as tall as its text and only the room
 * around it scrolls: the browser then brings the field into view as a whole, at its first line. No API tells where a
 * character of a `<textarea>` lies, so a hidden copy that ends with the selection is measured.
 *
 * @param field A field in the page whose selection holds the words.
 */
export function scrollToFieldSelection(field: HTMLTextAreaElement | HTMLInputElement): void {
  if (!(field instanceof HTMLTextAreaElement)) return;
  const selectionBottomPx = measureTextHeightPx(field, field.value.slice(0, field.selectionEnd));
  const lineHeightPx = Number.parseFloat(getComputedStyle(field).lineHeight);
  if (field.scrollHeight > field.clientHeight)
    field.scrollTop = selectionBottomPx - (field.clientHeight + lineHeightPx) / 2;
  const selectionBottomInFieldPx = selectionBottomPx - field.scrollTop;
  // For a moment the field counts as no taller than the line of the selection.
  field.style.scrollMarginBlock = `${lineHeightPx - selectionBottomInFieldPx}px ${selectionBottomInFieldPx - field.offsetHeight}px`;
  field.scrollIntoView({ block: "center" });
  field.style.scrollMarginBlock = "";
}

/** How high a text stands in a field, from the field's upper edge to the end of the text's last line, in CSS pixels. */
function measureTextHeightPx(field: HTMLTextAreaElement, text: string): number {
  const fieldCopy = field.cloneNode() as HTMLTextAreaElement;
  fieldCopy.removeAttribute("id");
  fieldCopy.value = text;
  Object.assign(fieldCopy.style, {
    position: "absolute",
    visibility: "hidden",
    inlineSize: `${field.offsetWidth}px`,
    blockSize: "0",
    minBlockSize: "0",
  });
  field.after(fieldCopy);
  const heightPx = fieldCopy.scrollHeight;
  fieldCopy.remove();
  return heightPx;
}
