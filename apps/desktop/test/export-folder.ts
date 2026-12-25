/** Export folder for tests of the export. */
import { mkdirSync } from "node:fs";
import { join } from "node:path";

/** Creates an export folder, as the person chooses it in the folder dialog: an export never creates it itself. */
export function createExportFolder(...pathSegments: string[]): string {
  const exportFolder = join(...pathSegments);
  mkdirSync(exportFolder, { recursive: true });
  return exportFolder;
}
