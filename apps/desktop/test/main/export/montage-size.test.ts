/**
 * Estimated size of the montage video in the “Ausgeben” (export) step (`apps/desktop/src/main/export/estimates/montage-size.ts`): the
 * estimate learns from the last exports. The second part needs ffmpeg, otherwise skipped.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectStore } from "@feldspur/core";
import { applyImport, createSessionTranscript, DEFAULT_FORMAT, scanPaths } from "@feldspur/media";
import { describe, expect, it, vi } from "vite-plus/test";
import { hasFFmpeg, makeSyncVideo } from "../../../../../packages/media/test/fixtures.ts";
import { mockPowerSaveBlocker } from "../../power-blocker.ts";

const userData = mkdtempSync(join(tmpdir(), "feldspur-size-"));
vi.mock("electron", () => ({
  app: { getPath: () => userData },
  ipcMain: { on: () => {}, handle: () => {} },
  powerSaveBlocker: mockPowerSaveBlocker(),
}));
const { learnMontageSize, getLearnedPictureSizeFactor } =
  await import("../../../src/main/export/estimates/montage-size.ts");
const { getSessionExportOverview } = await import("../../../src/main/export/scopes/session-export-overview.ts");

const sizeFactorPath = join(userData, "groessenschaetzung.json");

describe("size estimate learns from the last exports", () => {
  it("stays with the estimate without exports, also with a file from before v0.6.0", () => {
    expect(getLearnedPictureSizeFactor("balanced")).toBe(1);
    writeFileSync(sizeFactorPath, JSON.stringify({ ratios: [0.65, 1.24] }));
    expect(getLearnedPictureSizeFactor("balanced")).toBe(1);
  });

  it.each`
    situation                                                | ratiosByKind                               | sizeFactor
    ${"half and twice as big cancel out"}                    | ${{ small: [0.5, 2] }}                     | ${1}
    ${"another level does not count next to the own one"}    | ${{ small: [1.7, 1.7], high: [0.4] }}      | ${1.7}
    ${"without an own one, those of the other levels count"} | ${{ balanced: [0.8], high: [0.8] }}        | ${0.8}
    ${"nonsense is skipped"}                                 | ${{ small: [1.7, "x", 1.7, -1], high: 3 }} | ${1.7}
  `("takes the geometric mean of a level: $situation", ({ ratiosByKind, sizeFactor }) => {
    writeFileSync(sizeFactorPath, JSON.stringify({ ratiosByKind }));
    expect(getLearnedPictureSizeFactor("small")).toBeCloseTo(sizeFactor);
  });
});

describe.skipIf(!hasFFmpeg())("size estimate after an export", () => {
  it("remembers how far off the estimate was and then hits the real size", async () => {
    // Given: a session with a short video, no remembered factors yet
    const folder = mkdtempSync(join(tmpdir(), "feldspur-size-export-"));
    rmSync(sizeFactorPath, { force: true });
    const raw = join(folder, "roh");
    mkdirSync(raw);
    makeSyncVideo(join(raw, "C0001.MP4"), { seconds: 8, creationTime: "2026-09-14T08:18:47.000000Z" });
    const store = ProjectStore.open(":memory:");
    const sessionId = store.addSession({ title: "Testmarkt", date: "2026-09-14", extra: {} }).id;
    applyImport(store, sessionId, await scanPaths([raw]));
    const before = getSessionExportOverview(store, sessionId).montageVideoEstimate.sizeBytes;
    // When: the exported video is 1.7 times as big as estimated
    const mp4 = join(folder, "Montage.mp4");
    writeFileSync(mp4, Buffer.alloc(Math.round(before * 1.7)));
    learnMontageSize(createSessionTranscript(store, sessionId), mp4, true, DEFAULT_FORMAT);
    // Then: one factor is remembered, and the next estimate hits the real size
    expect(JSON.parse(readFileSync(sizeFactorPath, "utf8")).ratiosByKind.balanced).toHaveLength(1);
    expect(getSessionExportOverview(store, sessionId).montageVideoEstimate.sizeBytes / statSync(mp4).size).toBeCloseTo(
      1,
      3,
    );
    store.close();
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });
});
