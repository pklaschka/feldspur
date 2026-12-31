/**
 * CSV for Excel and LibreOffice: semicolon, line ending CRLF, UTF-8 with BOM, so umlauts arrive correctly.
 * Shared by the companion log (`packages/media/src/export/documents/companion-log.ts`) and the change log
 * (`apps/desktop/src/main/project/changelog.ts`, imported as `@feldspur/media/csv`).
 */

/**
 * Text that begins with = + - @ tab or carriage return would be taken for a formula by Excel and LibreOffice: “- lacht”
 * would become #NAME?, “=HYPERLINK(…)” a link. A leading apostrophe keeps it text (OWASP recommendation on CSV
 * injection). Applies to every text cell, also to “+0:03”; numbers stay numbers.
 */
const FORMULA_START = /^[=+\-@\t\r]/;

/** Rows as CSV text; the first row is usually the column headers. */
export function formatExcelCsv(rows: readonly (readonly unknown[])[]): string {
  return `﻿${rows.map((row) => row.map(formatCsvCell).join(";")).join("\r\n")}\r\n`;
}

function formatCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? "" : typeof value === "string" ? value : JSON.stringify(value);
  const defused = typeof value === "string" && FORMULA_START.test(raw) ? `'${raw}` : raw;
  return /[;"\r\n]/.test(defused) ? `"${defused.replace(/"/g, '""')}"` : defused;
}
