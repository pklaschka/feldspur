/**
 * Montage video when a segment fails (`renderMontage` in `packages/media/src/montage/montage-video.ts`): the first
 * error is reported, and no ffmpeg process keeps running. Not on Windows.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectStore } from "@feldspur/core";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { applyImport, scanPaths } from "../../src/import/import.ts";
import { renderMontage, type OverlayRenderer } from "../../src/montage/montage-video.ts";
import { createSessionTranscript } from "../../src/session-transcript/session-transcript.ts";
import { hasFFmpeg, makeSyncVideo } from "../fixtures.ts";

// Issue #136: if a segment fails, the others and the audio are terminated before renderMontage returns.
describe.skipIf(!hasFFmpeg() || process.platform === "win32")("Montage video on an error", () => {
  let folder: string;
  let store: ProjectStore;
  let sessionId: string;
  let png: Buffer;

  beforeAll(async () => {
    folder = mkdtempSync(join(tmpdir(), "feldspur-montage-fail-"));
    const raw = join(folder, "roh");
    mkdirSync(raw);
    // Drei Abschnitte à 60 s.
    makeSyncVideo(join(raw, "C0001.MP4"), { seconds: 150, creationTime: "2026-09-14T08:18:47.000000Z" });
    store = ProjectStore.open(":memory:");
    sessionId = store.addSession({ title: "Fehler", date: "2026-09-14" }).id;
    applyImport(store, sessionId, await scanPaths([raw]));
    const emptyPng = join(folder, "leer.png");
    execFileSync("ffmpeg", [
      "-v",
      "error",
      "-y",
      "-f",
      "lavfi",
      "-i",
      "color=c=black@0:s=1280x720,format=rgba",
      "-frames:v",
      "1",
      emptyPng,
    ]);
    png = readFileSync(emptyPng);
  });
  afterAll(() => {
    store?.close();
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });

  it("cancels the running segment and reports the first error", { timeout: 120_000 }, async () => {
    // Given: a 150 s video, three segments; the second fails on its overlays
    const sessionTranscript = createSessionTranscript(store, sessionId);
    const renderOverlay: OverlayRenderer = async (_h, frames) => {
      if (frames[0]!.montageMs >= 60_000) {
        await new Promise((resolve) => setTimeout(resolve, 800));
        throw new Error("Einblendung kaputt");
      }
      return frames.map(() => png);
    };
    const cacheFolder = join(folder, "zwischenspeicher");
    // When: the montage runs with two segments at the same time, then the first error comes back
    await expect(
      renderMontage(sessionTranscript, join(folder, "montage.mp4"), {
        workFolder: join(folder, "arbeit"),
        cacheFolder,
        overlay: renderOverlay,
        parallel: 2,
      }),
    ).rejects.toThrow("Einblendung kaputt");
    // Then: no ffmpeg left for this video (image or audio), and the first segment was not rendered to the end.
    expect(findRunning(folder)).toEqual([]);
    expect(readdirSync(cacheFolder).filter((fileName) => fileName.endsWith(".mp4"))).toEqual([]);
  });
});

/** Is a process still running whose command line names the folder? (pgrep exists on Linux and macOS.) */
function findRunning(folder: string): string[] {
  try {
    return execFileSync("pgrep", ["-f", folder]).toString().trim().split("\n").filter(Boolean);
  } catch {
    return []; // pgrep exits with 1 if nothing matches
  }
}
