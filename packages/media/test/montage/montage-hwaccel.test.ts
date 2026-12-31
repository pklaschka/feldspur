/**
 * Montage video when hardware decoding fails (`renderMontage` in `packages/media/src/montage/montage-video.ts`): a
 * simulated ffmpeg fails as soon as hardware decoding is requested. Not on Windows.
 */
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectStore } from "@feldspur/core";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { applyImport, scanPaths } from "../../src/import/import.ts";
import { renderMontage } from "../../src/montage/montage-video.ts";
import { createSessionTranscript } from "../../src/session-transcript/session-transcript.ts";
import { setToolPaths, getToolPaths } from "../../src/tools.ts";
import { hasFFmpeg, makeSyncVideo } from "../fixtures.ts";

/**
 * The static ffmpeg on Linux lacks the devices for `-hwaccel auto` without graphics driver libraries (libva, CUDA);
 * it then aborts with an assertion. The montage video is still created, without hardware decoding.
 */
describe.skipIf(!hasFFmpeg() || process.platform === "win32")("Montage video without hardware decoding", () => {
  let folder: string;
  let store: ProjectStore;
  let sessionId: string;
  let calls: string;
  /** If this file exists, every image segment fails, even without hardware decoding. */
  let broken: string;
  const before = getToolPaths();

  beforeAll(async () => {
    folder = mkdtempSync(join(tmpdir(), "feldspur-hwaccel-"));
    const raw = join(folder, "roh");
    mkdirSync(raw);
    makeSyncVideo(join(raw, "C0001.MP4"), { seconds: 4, creationTime: "2026-09-14T08:18:47.000000Z" });
    store = ProjectStore.open(":memory:");
    sessionId = store.addSession({ title: "Ohne Treiber", date: "2026-09-14" }).id;
    applyImport(store, sessionId, await scanPaths([raw]));
    // An ffmpeg that crashes on -hwaccel like the static one on a computer without libva, otherwise the real one.
    const fake = join(folder, "ffmpeg");
    calls = join(folder, "aufrufe.txt");
    broken = join(folder, "kaputt");
    writeFileSync(
      fake,
      `#!/bin/sh
for a in "$@"; do
  if [ "$a" = "-hwaccel" ]; then
    echo hwaccel >> ${quoteShell(calls)}
    echo "ffmpeg: libva-drm.so.2.init.c:122: load_library: Assertion failed." >&2
    kill -ABRT $$
    exit 134
  fi
done
for a in "$@"; do
  if [ "$a" = "-frames:v" ] && [ -e ${quoteShell(broken)} ]; then
    echo "Abschnitt kaputt" >&2
    exit 1
  fi
done
exec ${quoteShell(before.ffmpeg)} "$@"
`,
    );
    chmodSync(fake, 0o755);
    setToolPaths({ ffmpeg: fake });
  });
  afterAll(() => {
    setToolPaths(before);
    store?.close();
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });

  it("reports the actual error and keeps hardware decoding", { timeout: 120_000 }, async () => {
    // Given: the segment fails with and without hardware decoding
    const sessionTranscript = createSessionTranscript(store, sessionId);
    writeFileSync(broken, "");
    // When: the montage video is rendered, then the error of the run without hardware decoding comes back
    await expect(
      renderMontage(sessionTranscript, join(folder, "kaputt.mp4"), {
        workFolder: join(folder, "a0"),
        cacheFolder: join(folder, "c0"),
      }),
    ).rejects.toThrow("Abschnitt kaputt");
    rmSync(broken);
    // Then: there was one attempt with hardware decoding; the next test shows that it stayed switched on
    expect(getHwCalls(calls)).toBe(1);
    rmSync(calls);
  });

  it(
    "renders the segment again without hardware decoding and afterwards right away without",
    { timeout: 120_000 },
    async () => {
      // Given: an ffmpeg that crashes on -hwaccel, and no successful run without yet
      const sessionTranscript = createSessionTranscript(store, sessionId);
      const out = join(folder, "montage.mp4");
      const progress: number[] = [];
      // When: the montage video is rendered twice (the second time without cache)
      await renderMontage(sessionTranscript, out, {
        workFolder: join(folder, "a1"),
        cacheFolder: join(folder, "c1"),
        onProgress: (done) => progress.push(done),
      });
      const first = getHwCalls(calls);
      await renderMontage(sessionTranscript, join(folder, "again.mp4"), {
        workFolder: join(folder, "a2"),
        cacheFolder: join(folder, "c2"),
      });
      // Then: both videos are created completely, and only the first run tried hardware decoding
      expect(first).toBe(1);
      expect(getHwCalls(calls)).toBe(first);
      expect(progress.at(-1)).toBeGreaterThanOrEqual(4);
      for (const fileName of [out, join(folder, "again.mp4")]) {
        const seconds = Number(
          execFileSync("ffprobe", [
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "csv=p=0",
            fileName,
          ]).toString(),
        );
        expect(seconds).toBeGreaterThan(3.5);
      }
    },
  );
});

/** Put in single quotes for the shell (paths with spaces). */
function quoteShell(text: string) {
  return `'${text.replace(/'/g, "'\\''")}'`;
}
function getHwCalls(file: string) {
  return existsSync(file) ? readFileSync(file, "utf8").trim().split("\n").length : 0;
}
