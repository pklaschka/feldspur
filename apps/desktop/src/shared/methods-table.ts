/**
 * “Tabelle für den Methodenteil” (table for the methods section, issue #149) in the app: the tables themselves come
 * from `@feldspur/media` (the same ones are in the export's LIESMICH), here the software line is added.
 *
 * Used by the overview (`apps/desktop/src/renderer/project/overview/`) and, when exporting, by the main process
 * (`apps/desktop/src/main/ipc/export.ts`), which passes the line on to the LIESMICH.
 */
import { formatCitation, type CitationInput } from "./citation.ts";

export * from "@feldspur/media/methods-table";

/** Line below the tables: what they were made with. */
export function formatSoftwareLine(citation: CitationInput): string {
  return `Zusammengeführt und ausgegeben mit Feldspur, Version ${citation.version}: ${formatCitation("apa", citation)}`;
}
