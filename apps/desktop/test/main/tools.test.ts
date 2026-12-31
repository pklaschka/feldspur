/**
 * Where the app finds ffmpeg and ffprobe (`apps/desktop/src/main/tools.ts`): environment variable before bundled
 * programs before the PATH.
 */
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { resolveToolPaths } from "../../src/main/tools.ts";

describe("resolveToolPaths", () => {
  const resourcesFolder = join("/app", "resources");
  it("takes the bundled programs if they exist", () => {
    const has = new Set([join(resourcesFolder, "bin", "ffmpeg.exe"), join(resourcesFolder, "bin", "ffprobe.exe")]);
    expect(resolveToolPaths({}, resourcesFolder, ".exe", (path) => has.has(path))).toEqual({
      ffmpeg: join(resourcesFolder, "bin", "ffmpeg.exe"),
      ffprobe: join(resourcesFolder, "bin", "ffprobe.exe"),
    });
  });
  it("falls back to the PATH without bundled programs", () => {
    expect(resolveToolPaths({}, resourcesFolder, "", () => false)).toEqual({ ffmpeg: "ffmpeg", ffprobe: "ffprobe" });
    expect(resolveToolPaths({}, null, "", () => true)).toEqual({ ffmpeg: "ffmpeg", ffprobe: "ffprobe" });
  });
  it("an environment variable takes precedence for its program", () => {
    const toolPaths = resolveToolPaths({ FELDSPUR_FFMPEG: "/x/ffmpeg" }, resourcesFolder, "", () => true);
    expect(toolPaths.ffmpeg).toBe("/x/ffmpeg");
    expect(toolPaths.ffprobe).toBe(join(resourcesFolder, "bin", "ffprobe"));
  });
});
