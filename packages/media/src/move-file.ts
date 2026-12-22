/**
 * Moving a finished file to its place while the montage is rendered. On Windows a file ffmpeg has just written can stay
 * locked for a moment after ffmpeg ended (the virus scanner reads it); that must not make the export fail. Used by
 * `montage-video.ts`.
 */
import { toMilliseconds } from "@feldspur/core/time";
import { copyFile, rename } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";

/** The errors a file briefly held by another program gives. */
const LOCKED_FILE_ERROR_CODES: ReadonlySet<string | undefined> = new Set(["EBUSY", "EPERM", "EACCES"]);

/** How often a locked file is tried again; the waits grow by `RETRY_DELAY_DURATION_MS` each, 5.5 s in all. */
const RETRY_COUNT = 10;
const RETRY_DELAY_DURATION_MS = toMilliseconds({ milliseconds: 100 });

/** Renames a file; where that is not possible (another drive), copies it. A locked file is tried again for a while. */
export async function moveFile(fromPath: string, toPath: string): Promise<void> {
  for (let retryIndex = 0; ; retryIndex++) {
    try {
      await rename(fromPath, toPath).catch(() => copyFile(fromPath, toPath));
      return;
    } catch (error) {
      const isLocked = LOCKED_FILE_ERROR_CODES.has((error as NodeJS.ErrnoException).code);
      if (!isLocked || retryIndex >= RETRY_COUNT) throw error;
      await wait((retryIndex + 1) * RETRY_DELAY_DURATION_MS);
    }
  }
}
