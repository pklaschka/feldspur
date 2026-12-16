/**
 * Text for XML (FCPXML, .xlsx): escape special characters and remove control characters that XML 1.0 does not allow.
 * Otherwise Resolve or Excel reject the whole file, e.g. because of a tab from a file name.
 */
const ENTITY: Record<string, string> = { "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" };

/** Text for element content and attributes in XML. */
export function escapeXml(text: string): string {
  return (
    text
      // eslint-disable-next-line no-control-regex -- remove control characters not allowed in XML 1.0
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
      .replace(/[<>&"']/g, (character) => ENTITY[character]!)
  );
}

/** Text for HTML and SVG (LIESMICH, methods section, field calendar): escape `&`, `<`, `>` and `"`. */
export function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
