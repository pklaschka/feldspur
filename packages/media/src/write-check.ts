/**
 * Writing for the export: pre-check of existing target files and understandable messages for write errors.
 *
 * Context: “Ausgeben” (export) step, used by `exportSession` (`packages/media/src/export.ts`). The case it is
 * mainly about: an earlier export in the same folder is still open in Word, Excel or MAXQDA.
 */
import { open } from "node:fs/promises";
import { basename, dirname, resolve, sep } from "node:path";
import { defineErrors, type ErrorsOf, outside } from "@feldspur/core/errors";

const E = defineErrors("media/write-check", {
  fileOpenElsewhere: outside<{ file: string }>(),
  someFileOpenElsewhere: outside(),
  diskFull: outside(),
  noWriteAccess: outside<{ dir: string }>(),
  isFolder: outside<{ file: string }>(),
});
/** Errors from this module; their texts are in `apps/desktop/src/renderer/errors/texts/`. */
export type WriteCheckErrors = ErrorsOf<typeof E>;

/**
 * Turns the known write errors (EBUSY/EPERM, ENOSPC, EACCES) into an error with its own code, for which the
 * UI has an understandable text; the cause stays attached. Everything else comes back unchanged.
 * `fallbackDir` names the folder if the error carries no path.
 */
export function toFriendlyWriteError(failure: unknown, fallbackDir = ""): unknown {
  const error = failure as NodeJS.ErrnoException;
  const path = typeof error?.path === "string" ? error.path : "";
  switch (error?.code) {
    case "EBUSY":
    case "EPERM":
      return path
        ? E.fileOpenElsewhere({ file: basename(path) }, { cause: failure })
        : E.someFileOpenElsewhere({}, { cause: failure });
    case "ENOSPC":
      return E.diskFull({}, { cause: failure });
    case "EACCES":
      return E.noWriteAccess({ dir: path ? dirname(path) : fallbackDir }, { cause: failure });
    default:
      return failure;
  }
}

/**
 * Like friendlyWriteError, but only for errors on files under `dir` (or without a path); a locked
 * cache or working folder is not a problem of the export folder. A full disk stays understandable.
 */
export function toFriendlyWriteErrorIn(failure: unknown, dir: string): unknown {
  const error = failure as NodeJS.ErrnoException;
  if (typeof error?.path === "string" && error.code !== "ENOSPC") {
    const root = resolve(dir);
    const path = resolve(error.path);
    if (path !== root && !path.startsWith(root + sep)) return failure;
  }
  return toFriendlyWriteError(failure, dir);
}

/**
 * Checks before the long work whether existing target files are writable (not locked, not read-only).
 * Files that do not exist yet are fine. Throws at the first file that does not work.
 */
export async function ensureWritable(paths: string[]): Promise<void> {
  for (const path of paths) {
    let fileHandle;
    try {
      fileHandle = await open(path, "r+");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") continue;
      throw toFriendlyWriteError(error);
    }
    // On Windows a folder can be opened like this too; one in place of the target file is never writable.
    const isDir = (await fileHandle.stat()).isDirectory();
    await fileHandle.close();
    if (isDir) throw E.isFolder({ file: basename(path) });
  }
}
