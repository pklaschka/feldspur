/**
 * All errors the media package registers (`defineErrors`, `packages/core/src/errors.ts`) as a type: code and values.
 * With it the UI requires a text for every code (`apps/desktop/src/renderer/errors/texts.ts`). If a module registers
 * new errors, its type is added here; a test in the app checks that none is missing.
 *
 * Types only, so the UI can import the file without pulling in Node modules.
 */
import type { AnalyzeErrors } from "./analysis/analyze.ts";
import type { MediaExportErrors } from "./export/export-errors.ts";
import type { ImportErrors } from "./import/import.ts";
import type { OriginalsCopyErrors } from "./export/originals-copy.ts";
import type { PDFPagesErrors } from "./pdf-pages.ts";
import type { ProcessErrors } from "./process.ts";
import type { StillsErrors } from "./montage/stills.ts";
import type { RecordingTranscriptImportErrors } from "./import/recording-transcript-import.ts";
import type { WriteCheckErrors } from "./export/write-check.ts";

export type MediaErrors = AnalyzeErrors &
  MediaExportErrors &
  ImportErrors &
  OriginalsCopyErrors &
  PDFPagesErrors &
  ProcessErrors &
  StillsErrors &
  RecordingTranscriptImportErrors &
  WriteCheckErrors;
