/**
 * Alle Fehler, die der Kern anmeldet (`defineErrors`, `packages/core/src/errors.ts`), als Typ: Kennung und Werte.
 * Die Oberfläche verlangt damit zu jeder Kennung einen Text (`apps/desktop/src/renderer/errors/texts.ts`). Meldet
 * ein Modul des Kerns neue Fehler an, kommt sein Typ hier dazu; ein Test in der App prüft, dass keiner fehlt.
 *
 * Nur Typen, damit die Oberfläche die Datei einbinden kann, ohne SQLite mitzuziehen.
 */
import type { DbErrors } from "./db/store.ts";
import type { FilenameErrors } from "./filename.ts";

export type CoreErrors = DbErrors & FilenameErrors;
