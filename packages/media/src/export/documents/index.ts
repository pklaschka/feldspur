/** Door of `documents`: everything that gets written as a document, such as Word and Excel. */
export { COMPANION_LOG_START, type CompanionLogDetails, formatCompanionLogCsv } from "./companion-log.ts";
export { formatExcelCsv } from "./csv.ts";
export { getDocumentVariables } from "./document-variables.ts";
export {
  createSessionTranscriptDocx,
  type DocxOptions,
  SESSION_TRANSCRIPT_CONTEXT_COLOR,
  SESSION_TRANSCRIPT_KIND_COLOR,
  SESSION_TRANSCRIPT_PLAIN_TIME_COLOR,
} from "./docx.ts";
export {
  getMethodsNumbers,
  getMethodsSummary,
  type MethodsBasis,
  type MethodsMaterialRow,
  type MethodsSessionSummary,
} from "./methods-summary.ts";
export {
  combineMaterial,
  filterSessionsWithExport,
  formatBasisText,
  formatHms,
  formatMethodsHtml,
  formatMethodsMarkdown,
  formatMethodsPlainText,
  getMaterialTable,
  getOutputTable,
  hasSomethingToExport,
  METHODS_HANDBOOK_URL,
  type MethodsNumbers,
  type MethodsTable,
} from "./methods-table.ts";
export { F4_IMPORT_TEXT, formatReadmeHtml, formatTableHtml, README_CSS, type ReadmeOptions } from "./readme.ts";
export { type Cell, createXlsx } from "./xlsx.ts";
export { findZipEntry } from "./zip.ts";
