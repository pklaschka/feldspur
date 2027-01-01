/** Where the packaged app finds the native part of better-sqlite3. */
import { join } from "node:path";
import { app } from "electron";
import { existsSync } from "node:fs";

/** Options for everything in `packages/core` that opens a project file (including checking and copying backups). */
export function getBindingOptions(): { nativeBinding?: string } {
  const nativeBinding = findNativeBinding();
  return nativeBinding ? { nativeBinding } : {};
}

/** The bundled app loads better-sqlite3 via a file next to the app (see scripts/fetch-electron-sqlite.mjs). */
function findNativeBinding(): string | undefined {
  const candidates = [
    join(process.resourcesPath ?? "", "native", "better_sqlite3.node"),
    join(app.getAppPath(), "native", `${process.platform}-${process.arch}`, "better_sqlite3.node"),
  ];
  return candidates.find((candidatePath) => existsSync(candidatePath));
}
