/**
 * Cleaning up the cache for finished video segments (`pruneMontageCache` in
 * `packages/media/src/montage/montage-video.ts`).
 */
import { mkdirSync, mkdtempSync, readdirSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { pruneMontageCache } from "../../src/montage/montage-video.ts";

const DAY = 24 * 60 * 60 * 1000;
let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "feldspur-cache-"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("Montage cache", () => {
  it("clears away only sessions that have not been exported for 30 days", async () => {
    // Given: three sessions, exported 2, 29 and 45 days ago
    createCacheEntry("frisch", 2);
    createCacheEntry("knapp", 29);
    createCacheEntry("alt", 45);
    // When: Feldspur starts
    const removed = await pruneMontageCache(root);
    // Then: only the old one is gone
    expect(removed).toEqual([join(root, "alt")]);
    expect(readdirSync(root).sort()).toEqual(["frisch", "knapp"]);
  });

  it("does nothing if there is no cache yet", async () => {
    expect(await pruneMontageCache(join(root, "does-not-exist"))).toEqual([]);
  });
});

/** Cache of a session, last exported `days` days ago. */
function createCacheEntry(name: string, days: number) {
  const folder = join(root, name);
  mkdirSync(folder);
  writeFileSync(join(folder, "abschnitt.mp4"), "x");
  const modifiedAt = new Date(Date.now() - days * DAY);
  utimesSync(folder, modifiedAt, modifiedAt);
}
