/**
 * Moving a finished file to its place while the montage is rendered. On Windows a file ffmpeg has just written can stay
 * locked for a moment after ffmpeg ended (the virus scanner reads it); that must not make the export fail. Used by
 * `montage-video.ts`, which moves segments and audio tracks into the cache: whatever lies there under its name is taken
 * as complete by every later export, so half a file must never get that name.
 */
import { toMilliseconds } from "@feldspur/core/time";
import { copyFile, rename, rm } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";

/** The errors a file briefly held by another program gives. */
const LOCKED_FILE_ERROR_CODES: ReadonlySet<string | undefined> = new Set(["EBUSY", "EPERM", "EACCES"]);

/** How often a locked file is tried again; the waits grow by `RETRY_DELAY_DURATION_MS` each, 5.5 s in all. */
const RETRY_COUNT = 10;
const RETRY_DELAY_DURATION_MS = toMilliseconds({ milliseconds: 100 });

/**
 * Renames a file; where that is not possible (another drive), copies it and leaves the file at `fromPath`. A locked file
 * is tried again for a while.
 */
export async function moveFile(fromPath: string, toPath: string): Promise<void> {
  for (let retryIndex = 0; ; retryIndex++) {
    try {
      await rename(fromPath, toPath).catch(() => copyFileWhole(fromPath, toPath));
      return;
    } catch (error) {
      const isLocked = LOCKED_FILE_ERROR_CODES.has((error as NodeJS.ErrnoException).code);
      if (!isLocked || retryIndex >= RETRY_COUNT) throw error;
      await wait((retryIndex + 1) * RETRY_DELAY_DURATION_MS);
    }
  }
}

/**
 * Copies a file so that `toPath` only ever names a complete one: a copy that ends early (full drive, crash) would
 * otherwise leave half a file there.
 */
async function copyFileWhole(fromPath: string, toPath: string): Promise<void> {
  const copyInProgressPath = getCopyInProgressPath(toPath);
  try {
    await copyFile(fromPath, copyInProgressPath);
    await rename(copyInProgressPath, toPath);
  } catch (error) {
    await rm(copyInProgressPath, { force: true }).catch(() => {});
    throw error;
  }
}

/** What a copy is called while it is written, next to its place. */
function getCopyInProgressPath(toPath: string) {
  return `${toPath}.copying`;
}
