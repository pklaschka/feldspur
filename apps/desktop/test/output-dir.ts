/** Output folder for tests of the export. */
import { mkdirSync } from "node:fs";
import { join } from "node:path";

/** Creates an output folder, as the person chooses it in the folder dialog: an export never creates it itself. */
export function createOutputDir(...pathSegments: string[]): string {
  const outputDir = join(...pathSegments);
  mkdirSync(outputDir, { recursive: true });
  return outputDir;
}
