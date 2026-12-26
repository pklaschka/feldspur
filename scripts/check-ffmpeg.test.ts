/**
 * Tests the ffmpeg check from `scripts/check-ffmpeg.mjs`: reading the lists and, if an ffmpeg is there, the
 * test run. The occasion was a macOS build without zlib and thus without PNG decoder, on which the export failed.
 */
import { execFileSync } from "node:child_process";
import { chmodSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { checkFFmpeg, missing, parseList, REQUIRED } from "./check-ffmpeg.mjs";

const decoders = `Decoders:
 V..... = Video
 A..... = Audio
 ------
 V....D mjpeg                Motion JPEG
 VFS..D h264                 H.264 / AVC / MPEG-4 AVC / MPEG-4 part 10
 A....D aac                  AAC (Advanced Audio Coding)
`;

describe("ffmpeg check", () => {
  it("reads names from the lists, also several names per line", () => {
    // When: the list of decoders is read, then their names are there
    expect([...parseList(decoders)]).toEqual(expect.arrayContaining(["mjpeg", "h264", "aac"]));
    // When: a line carries several names, then each one counts
    const demuxers = parseList(" D. = Demuxing supported\n --\n D  mov,mp4,m4a,3gp,3g2,mj2 QuickTime / MOV\n");
    expect(demuxers.has("mov")).toBe(true);
    expect(demuxers.has("mp4")).toBe(true);
    // When: it is the list of filters, then likewise
    const filters = parseList(" ... overlay           VV->V      Overlay a video source on top of the input.\n");
    expect(filters.has("overlay")).toBe(true);
  });

  it("reports a build without PNG decoder (macOS build without zlib)", () => {
    const gone = missing({ decoders: parseList(decoders) }, { decoders: ["png", "mjpeg"] });
    expect(gone).toEqual({ decoders: ["png"] });
  });

  it("requires PNG because the montage video's overlays are PNG sequences", () => {
    expect(REQUIRED.decoders).toContain("png");
    expect(REQUIRED.demuxers).toContain("image2");
    expect(REQUIRED.filters).toContain("overlay");
  });

  const ffmpeg = process.env.FELDSPUR_FFMPEG ?? "ffmpeg";
  let available = true;
  try {
    execFileSync(ffmpeg, ["-version"], { stdio: "ignore" });
  } catch {
    available = false;
  }
  it.skipIf(!available)("the installed ffmpeg passes the check including the test run", () => {
    expect(checkFFmpeg(ffmpeg)).toEqual([]);
  });

  it.skipIf(!available || process.platform === "win32")("fails with an ffmpeg without PNG decoder", () => {
    // Given: an ffmpeg like the macOS build without zlib, whose list knows no png
    const folder = mkdtempSync(join(tmpdir(), "feldspur-without-png-"));
    const fake = join(folder, "ffmpeg");
    writeFileSync(
      fake,
      `#!/bin/sh\nif [ "$2" = "-decoders" ]; then "${ffmpeg}" "$@" | grep -v ' png '; else exec "${ffmpeg}" "$@"; fi\n`,
    );
    chmodSync(fake, 0o755);
    // Then: it fails, and the message names the missing decoder
    expect(checkFFmpeg(fake)).toEqual(["decoders: png"]);
  });
});
