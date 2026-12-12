/**
 * Where ffmpeg and ffprobe are. `main.ts` asks once at startup and passes it on to `packages/media` (`setToolPaths`);
 * the programs are only started there (`packages/media/src/process.ts`).
 */
import { join } from "node:path";
import type { ToolPaths } from "@feldspur/media";

/**
 * Which ffmpeg/ffprobe the app uses, in this order:
 * 1. FELDSPUR_FFMPEG / FELDSPUR_FFPROBE from the environment,
 * 2. the bundled programs in the resources folder (resources/bin),
 * 3. whatever is on the PATH (development).
 *
 * Environment, folder and file check come in as arguments so the order can be tested without Electron. `exe` is the
 * platform's file extension (“.exe” on Windows, otherwise empty).
 */
export function resolveToolPaths(
  environment: Record<string, string | undefined>,
  resourcesPath: string | null,
  exe: string,
  exists: (path: string) => boolean,
): ToolPaths {
  const findBundledTool = (name: string) => {
    if (!resourcesPath) return null;
    const toolPath = join(resourcesPath, "bin", `${name}${exe}`);
    return exists(toolPath) ? toolPath : null;
  };
  return {
    ffmpeg: environment.FELDSPUR_FFMPEG || findBundledTool("ffmpeg") || "ffmpeg",
    ffprobe: environment.FELDSPUR_FFPROBE || findBundledTool("ffprobe") || "ffprobe",
  };
}
