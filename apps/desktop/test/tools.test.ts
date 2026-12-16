/**
 * Where the app finds ffmpeg and ffprobe (`apps/desktop/src/main/tools.ts`): environment variable before bundled
 * programs before the PATH.
 */
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { resolveToolPaths } from "../src/main/tools.ts";

describe("resolveToolPaths", () => {
  const resourcesDir = join("/app", "resources");
  it("takes the bundled programs if they exist", () => {
    const has = new Set([join(resourcesDir, "bin", "ffmpeg.exe"), join(resourcesDir, "bin", "ffprobe.exe")]);
    expect(resolveToolPaths({}, resourcesDir, ".exe", (path) => has.has(path))).toEqual({
      ffmpeg: join(resourcesDir, "bin", "ffmpeg.exe"),
      ffprobe: join(resourcesDir, "bin", "ffprobe.exe"),
    });
  });
  it("falls back to the PATH without bundled programs", () => {
    expect(resolveToolPaths({}, resourcesDir, "", () => false)).toEqual({ ffmpeg: "ffmpeg", ffprobe: "ffprobe" });
    expect(resolveToolPaths({}, null, "", () => true)).toEqual({ ffmpeg: "ffmpeg", ffprobe: "ffprobe" });
  });
  it("an environment variable takes precedence for its program", () => {
    const toolPaths = resolveToolPaths({ FELDSPUR_FFMPEG: "/x/ffmpeg" }, resourcesDir, "", () => true);
    expect(toolPaths.ffmpeg).toBe("/x/ffmpeg");
    expect(toolPaths.ffprobe).toBe(join(resourcesDir, "bin", "ffprobe"));
  });
});
