/** Export folder for tests of the export. */
import { mkdirSync } from "node:fs";
import { join } from "node:path";

/** Creates an export folder, as the person chooses it in the folder dialog: an export never creates it itself. */
export function createExportDir(...pathSegments: string[]): string {
  const exportDir = join(...pathSegments);
  mkdirSync(exportDir, { recursive: true });
  return exportDir;
}
