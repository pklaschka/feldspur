/**
 * The working folder of an export in the temp directory, for stills and uncompressed sound. For a long session it holds
 * gigabytes, so it must not stay behind: `exportSession` (`export.ts`) removes its own, and at its start the app removes
 * those of an app that crashed or was killed (`removeOutdatedWorkFolders`).
 */
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { log } from "../../log.ts";

const WORK_FOLDER_PREFIX = "feldspur-export-";
/** “feldspur-export-4711-a1B2c3”: the number is the process the folder belongs to. */
const WORK_FOLDER_NAME = new RegExp(`^${WORK_FOLDER_PREFIX}(?<processId>\\d+)-[^-]+$`);

/** Creates the working folder of an export. */
export function createWorkFolder(): Promise<string> {
  return mkdtemp(join(tmpdir(), `${WORK_FOLDER_PREFIX}${process.pid}-`));
}

/**
 * Removes the working folder. After a cancellation ffmpeg on Windows briefly keeps files in it open (EBUSY): several
 * attempts; if it still fails, the folder stays in the temp directory rather than masking the actual error.
 */
export async function removeWorkFolder(workFolder: string): Promise<void> {
  await rm(workFolder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }).then(
    () => log("export", `working folder removed: ${workFolder}`),
    (error: unknown) =>
      log("export", `working folder stays (${error instanceof Error ? error.message : String(error)})`),
  );
}

/** Removes the working folders whose app no longer runs. One whose number another program has by now stays until later. */
export async function removeOutdatedWorkFolders(): Promise<void> {
  const entries = await readdir(tmpdir(), { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    const processId = WORK_FOLDER_NAME.exec(entry.name)?.groups?.processId;
    if (entry.isDirectory() && processId && !isProcessRunning(Number(processId)))
      await removeWorkFolder(join(tmpdir(), entry.name));
  }
}

/** Whether a process runs, also one of another person (EPERM). */
function isProcessRunning(processId: number): boolean {
  try {
    process.kill(processId, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code !== "ESRCH";
  }
}
