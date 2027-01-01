/**
 * Writing for the export: pre-check of existing target files and understandable messages for write errors.
 *
 * Context: export of a session, used by `exportSession` (`export.ts`). The case it is
 * mainly about: an earlier export in the same folder is still open in Word, Excel or MAXQDA.
 */
import { randomUUID } from "node:crypto";
import { statSync } from "node:fs";
import { open, rm } from "node:fs/promises";
import { basename, dirname, join, resolve, sep } from "node:path";
import { defineErrors, type ErrorsOf, defineOutsideError } from "@feldspur/core/errors";
import { getPartFilePath, getShownFileName } from "./export-write.ts";
import { ToolError } from "../../process.ts";

const E = defineErrors("media/write-check", {
  fileOpenElsewhere: defineOutsideError<{ file: string }>(),
  someFileOpenElsewhere: defineOutsideError(),
  diskFull: defineOutsideError(),
  noWriteAccess: defineOutsideError<{ folder: string }>(),
  /** One file that lies there must not be changed, while its folder may be. */
  fileWriteProtected: defineOutsideError<{ file: string }>(),
  isFolder: defineOutsideError<{ file: string }>(),
});
/** Errors from this module; their texts are in `apps/desktop/src/renderer/errors/texts/`. */
export type WriteCheckErrors = ErrorsOf<typeof E>;

/** What ffmpeg reports about a full drive, on Linux and macOS and on Windows. */
const TOOL_DISK_FULL_MESSAGE = /No space left on device|not enough space on the disk/i;

/** The permission bits that let anyone write a file; Windows clears them all for a file marked read-only. */
const WRITE_PERMISSION_BITS = 0o222;

/** The error for a full drive, where no amount can be named. */
export function createDiskFullError() {
  return E.diskFull();
}

/**
 * Turns the known write errors (EBUSY/EPERM, ENOSPC, EACCES/EROFS, EISDIR) into an error with its own code, for which the
 * UI has an understandable text; the cause stays attached. Everything else comes back unchanged.
 * `fallbackFolder` names the folder if the error carries no path.
 */
export function toFriendlyWriteError(failure: unknown, fallbackFolder = ""): unknown {
  if (failure instanceof ToolError && TOOL_DISK_FULL_MESSAGE.test(failure.stderr))
    return E.diskFull({}, { cause: failure });
  const error = failure as NodeJS.ErrnoException;
  const path = typeof error?.path === "string" ? error.path : "";
  if (error && isAboutWriteProtectedFile(error))
    return E.fileWriteProtected({ file: getShownFileName(path) }, { cause: failure });
  switch (error?.code) {
    case "EBUSY":
    case "EPERM":
      return path
        ? E.fileOpenElsewhere({ file: getShownFileName(path) }, { cause: failure })
        : E.someFileOpenElsewhere({}, { cause: failure });
    case "ENOSPC":
    // The copy of the project file is written by SQLite, with codes of its own.
    case "SQLITE_FULL":
      return E.diskFull({}, { cause: failure });
    case "EISDIR":
      return E.isFolder({ file: getShownFileName(path || fallbackFolder) }, { cause: failure });
    case "EACCES":
    // A drive that can only be read, or that the system switched to that after an error.
    case "EROFS":
      return E.noWriteAccess({ folder: path ? dirname(path) : fallbackFolder }, { cause: failure });
    default:
      return failure;
  }
}

/**
 * like toFriendlyWriteError, but only for errors on files under `folder` (or without a path); a locked cache or working
 * folder is not a problem of the session's export folder. A full disk stays understandable.
 */
export function toFriendlyWriteErrorIn(failure: unknown, folder: string): unknown {
  const error = failure as NodeJS.ErrnoException;
  if (typeof error?.path === "string" && error.code !== "ENOSPC") {
    const root = resolve(folder);
    const path = resolve(error.path);
    if (path !== root && !path.startsWith(root + sep)) return failure;
  }
  return toFriendlyWriteError(failure, folder);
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
    const isFolder = (await fileHandle.stat()).isDirectory();
    await fileHandle.close();
    if (isFolder) throw E.isFolder({ file: basename(path) });
  }
}

/**
 * Checks whether new files can be created in an existing folder, by creating one and removing it again: neither
 * permissions nor attributes say so reliably on Windows and network drives.
 */
export async function ensureFolderWritable(folder: string): Promise<void> {
  const probePath = getPartFilePath(join(folder, `${randomUUID()}.txt`));
  try {
    await (await open(probePath, "wx")).close();
  } catch (error) {
    // A missing permission is meant here, never a file someone has open: the file did not exist before.
    const { code } = error as NodeJS.ErrnoException;
    throw code === "EPERM" ? E.noWriteAccess({ folder }, { cause: error }) : toFriendlyWriteError(error, folder);
  } finally {
    await rm(probePath, { force: true, maxRetries: 3, retryDelay: 100 }).catch(() => {});
  }
}

/**
 * Whether an error says that one existing file is write-protected: it lies there and could not even be opened. A file
 * that could not be created or replaced is about the folder. Windows reports a read-only file like one that another
 * program holds (`EPERM`); there the file's attribute tells them apart.
 */
function isAboutWriteProtectedFile({ code, syscall, path }: NodeJS.ErrnoException): boolean {
  if (syscall !== "open" || typeof path !== "string") return false;
  const stats = statSync(path, { throwIfNoEntry: false });
  if (!stats?.isFile()) return false;
  return code === "EACCES" || (code === "EPERM" && (stats.mode & WRITE_PERMISSION_BITS) === 0);
}
