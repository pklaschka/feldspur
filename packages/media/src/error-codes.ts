/**
 * Alle Fehler, die das Medienpaket anmeldet (`defineErrors`, `packages/core/src/errors.ts`), als Typ: Kennung und
 * Werte. Die Oberfläche verlangt damit zu jeder Kennung einen Text (`apps/desktop/src/renderer/errors/texts.ts`).
 * Meldet ein Modul neue Fehler an, kommt sein Typ hier dazu; ein Test in der App prüft, dass keiner fehlt.
 *
 * Nur Typen, damit die Oberfläche die Datei einbinden kann, ohne Node-Module mitzuziehen.
 */
import type { AnalyzeErrors } from "./analyze.ts";
import type { MediaExportErrors } from "./export.ts";
import type { ImportErrors } from "./import.ts";
import type { OriginalsCopyErrors } from "./originals-copy.ts";
import type { ProcessErrors } from "./process.ts";
import type { StillsErrors } from "./stills.ts";
import type { TranscriptImportErrors } from "./transcript-import.ts";
import type { WriteCheckErrors } from "./write-check.ts";

export type MediaErrors = AnalyzeErrors &
  MediaExportErrors &
  ImportErrors &
  OriginalsCopyErrors &
  ProcessErrors &
  StillsErrors &
  TranscriptImportErrors &
  WriteCheckErrors;
