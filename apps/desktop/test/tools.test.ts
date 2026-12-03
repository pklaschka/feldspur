/**
 * Where the app finds ffmpeg and ffprobe (`apps/desktop/src/main/tools.ts`): environment variable before bundled
 * programs before the PATH.
 */
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { resolveToolPaths } from "../src/main/tools.ts";

describe("resolveToolPaths", () => {
  const res = join("/app", "resources");
  it("takes the bundled programs if they exist", () => {
    const has = new Set([join(res, "bin", "ffmpeg.exe"), join(res, "bin", "ffprobe.exe")]);
    expect(resolveToolPaths({}, res, ".exe", (p) => has.has(p))).toEqual({
      ffmpeg: join(res, "bin", "ffmpeg.exe"),
      ffprobe: join(res, "bin", "ffprobe.exe"),
    });
  });
  it("falls back to the PATH without bundled programs", () => {
    expect(resolveToolPaths({}, res, "", () => false)).toEqual({ ffmpeg: "ffmpeg", ffprobe: "ffprobe" });
    expect(resolveToolPaths({}, null, "", () => true)).toEqual({ ffmpeg: "ffmpeg", ffprobe: "ffprobe" });
  });
  it("an environment variable takes precedence for its program", () => {
    const r = resolveToolPaths({ FELDSPUR_FFMPEG: "/x/ffmpeg" }, res, "", () => true);
    expect(r.ffmpeg).toBe("/x/ffmpeg");
    expect(r.ffprobe).toBe(join(res, "bin", "ffprobe"));
  });
});
