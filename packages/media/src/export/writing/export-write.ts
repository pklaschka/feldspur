/**
 * Writing into an export folder: every file is created under a part name next to its place and renamed only once it is
 * complete. Under a final name there is therefore never half a file, not even after a crash or power loss.
 *
 * Context: the export's files (`export-folder.ts`) and the copies of the originals (`originals-copy.ts`).
 */
import { existsSync } from "node:fs";
import { open, readdir, rename, rm } from "node:fs/promises";
import { basename, extname, join, resolve, sep } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { createBugError } from "@feldspur/core/errors";
import { toMilliseconds } from "@feldspur/core/time";
import { log } from "../../log.ts";

/** What `writeViaPartFile` minds besides the content. */
interface WriteViaPartFileOptions {
  abortSignal?: AbortSignal;
  /**
   * Called when the part file is complete and on the drive, right before each attempt to give it its final name; an
   * error thrown here prevents that. Between two attempts the person may have saved the file that is already there.
   */
  beforeReplacing?: () => void | Promise<void>;
}

/** What marks a part file; it comes before the extension, because ffmpeg recognizes the format by the extension. */
const PART_FILE_MARK = ".feldspur-teil";

/** Errors of a file briefly held by another program (virus scanner, sync client, network drive). */
const LOCKED_FILE_ERROR_CODES: ReadonlySet<string | undefined> = new Set(["EBUSY", "EPERM", "EACCES"]);
/**
 * How often and at what interval renaming is tried: about five seconds in all. The part file is complete by then, for a
 * montage video the result of hours, and a virus scanner reads a large file for a while before it lets go.
 */
const RENAME_ATTEMPT_COUNT = 10;
const RENAME_RETRY_DURATION_MS = toMilliseconds({ milliseconds: 500 });

/** Path of the part file for a file: `…/Tag.mp4` → `…/Tag.feldspur-teil.mp4`. */
export function getPartFilePath(path: string): string {
  const extension = extname(path);
  return `${path.slice(0, path.length - extension.length)}${PART_FILE_MARK}${extension}`;
}

/** Path of an export file in the target folder; aborts if a name would lead out of the folder after all. */
export function getOutPath(outFolder: string, name: string): string {
  const folder = resolve(outFolder);
  const path = resolve(folder, name);
  if (!path.startsWith(folder + sep)) throw createBugError("media/export", `Invalid file name for the export: ${name}`);
  return path;
}

/**
 * Creates a file via its part file. If `writePartFile` fails or is cancelled, the file that was at `path` before stays
 * as it was and no part file is left.
 */
export async function writeViaPartFile(
  path: string,
  writePartFile: (partPath: string) => Promise<void>,
  options: WriteViaPartFileOptions = {},
): Promise<void> {
  const partPath = getPartFilePath(path);
  try {
    await rm(partPath, { force: true });
    await writePartFile(partPath);
    await flushFile(partPath);
    await replaceFile(partPath, path, options);
  } catch (error) {
    await removePartFile(partPath);
    throw error;
  }
}

/** Removes part files a crashed export left in a folder and, with `recursive`, in the folders below. */
export async function removeLeftPartFiles(folder: string, options: { recursive?: boolean } = {}): Promise<void> {
  if (!existsSync(folder)) return;
  for (const entry of await readdir(folder, { withFileTypes: true, recursive: options.recursive ?? false })) {
    if (!entry.isFile() || !isPartFileName(entry.name)) continue;
    log("export", `removes part file of an unfinished export: ${entry.name}`);
    await removePartFile(join(entry.parentPath, entry.name));
  }
}

/** Name under which a person knows the file at `path`: for a part file that of the file it becomes. */
export function getShownFileName(path: string): string {
  return basename(path).replace(PART_FILE_MARK, "");
}

/** Whether a file name is that of a part file (or of what SQLite puts next to one). */
function isPartFileName(fileName: string) {
  return fileName.includes(`${PART_FILE_MARK}.`);
}

/**
 * Puts a complete file in the place of another, in one step. A file someone holds is tried again for a while; if that
 * does not help, the error names the file in its place, not the part file.
 */
async function replaceFile(
  partPath: string,
  path: string,
  { abortSignal, beforeReplacing }: WriteViaPartFileOptions,
): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    abortSignal?.throwIfAborted();
    await beforeReplacing?.();
    // Cancelled just now: the old file stays.
    abortSignal?.throwIfAborted();
    try {
      await rename(partPath, path);
      return;
    } catch (error) {
      const isLocked = LOCKED_FILE_ERROR_CODES.has((error as NodeJS.ErrnoException).code);
      if (isLocked && attempt < RENAME_ATTEMPT_COUNT)
        await wait(RENAME_RETRY_DURATION_MS, undefined, { signal: abortSignal });
      else throw Object.assign(error as Error, { path });
    }
  }
}

/** Waits until a file is really on the drive, so that a power loss after renaming does not leave an empty file. */
async function flushFile(path: string): Promise<void> {
  const fileHandle = await open(path, "r+");
  try {
    // Some network drives cannot do it; the file is complete all the same.
    await fileHandle.sync().catch((error: unknown) => log("export", `not flushed: ${path} (${String(error)})`));
  } finally {
    await fileHandle.close();
  }
}

/** Removes a part file. On Windows an ffmpeg that just ended holds it for a moment, hence several attempts. */
async function removePartFile(partPath: string): Promise<void> {
  await rm(partPath, { force: true, maxRetries: 10, retryDelay: 100 }).catch((error: unknown) =>
    log("export", `part file stays: ${partPath} (${String(error)})`),
  );
}
