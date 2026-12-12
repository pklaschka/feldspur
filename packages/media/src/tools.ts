/**
 * Paths of the bundled programs. In the finished app ffprobe and
 * ffmpeg lie in the resources folder; in development the installation in PATH is enough.
 * The paths can be overridden via FELDSPUR_FFPROBE / FELDSPUR_FFMPEG.
 *
 * Context: at startup the main process sets the paths (`setToolPaths` in `apps/desktop/src/main/main.ts`,
 * determined by `apps/desktop/src/main/tools.ts`); they are only read by `runTool`
 * (`packages/media/src/process.ts`).
 */
export interface ToolPaths {
  ffprobe: string;
  ffmpeg: string;
}

let paths: ToolPaths = {
  ffprobe: process.env.FELDSPUR_FFPROBE ?? "ffprobe",
  ffmpeg: process.env.FELDSPUR_FFMPEG ?? "ffmpeg",
};

/** Replaces the given paths, the others stay. */
export function setToolPaths(next: Partial<ToolPaths>): void {
  paths = { ...paths, ...next };
}

export function getToolPaths(): ToolPaths {
  return paths;
}
