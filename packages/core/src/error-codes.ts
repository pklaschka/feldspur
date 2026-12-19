/**
 * All errors the core registers (`defineErrors`, `packages/core/src/errors.ts`) as a type: code and values. With it the
 * UI requires a text for every code (`apps/desktop/src/renderer/errors/texts.ts`). If a core module registers new
 * errors, its type is added here; a test in the app checks that none is missing.
 *
 * Types only, so the UI can import the file without pulling in SQLite.
 */
import type { DbErrors } from "./db/store.ts";
import type { SaveErrors } from "./db/save-failure.ts";
import type { FilenameErrors } from "./filename.ts";

export type CoreErrors = DbErrors & SaveErrors & FilenameErrors;
