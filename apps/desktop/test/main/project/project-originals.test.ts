/**
 * The originals of the whole project (`apps/desktop/src/main/originals/project-originals.ts`) and taking a changed file as the
 * new original (`acceptNewVersion` in `apps/desktop/src/main/originals/originals.ts`).
 */
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectStore } from "@feldspur/core";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { acceptNewVersion, getAllSources, searchOriginalsAmong } from "../../../src/main/originals/originals.ts";
import { checkProjectOriginals, getProjectOriginals } from "../../../src/main/originals/project-originals.ts";

let folder: string;
let store: ProjectStore;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "feldspur-project-orig-"));
  store = ProjectStore.create(join(folder, "t.feldspur"), { projectName: "Test" });
});
afterEach(() => {
  store.close();
  rmSync(folder, { recursive: true, force: true });
});

describe("the originals of the whole project", () => {
  it("counts per folder, names the sessions that use it, and lists what is not found", () => {
    // Given: B is gone, C grew
    const { first, second, sourceB, sourceC } = seed();
    rmSync(sourceB.originalPath);
    writeFileSync(sourceC.originalPath, "ton-c-länger");

    // When
    const originals = getProjectOriginals(store);

    // Then
    expect(originals.total).toBe(5);
    expect(originals.folders).toEqual([
      {
        path: join(folder, "markt"),
        sessionIds: [first.id],
        fileCount: 2,
        missingCount: 1,
        changedCount: 0,
        uncheckedCount: 1,
      },
      {
        path: join(folder, "tagebuch"),
        sessionIds: [first.id, second.id],
        fileCount: 2,
        missingCount: 0,
        changedCount: 0,
        uncheckedCount: 2,
      },
      {
        path: join(folder, "verein"),
        sessionIds: [second.id],
        fileCount: 1,
        missingCount: 0,
        changedCount: 1,
        uncheckedCount: 0,
      },
    ]);
    expect(originals.atRisk).toEqual([
      expect.objectContaining({
        sourceId: sourceB.id,
        sessionId: first.id,
        state: "missing",
        mismatch: { kind: "notFound" },
      }),
      expect.objectContaining({
        sourceId: sourceC.id,
        state: "changed",
        mismatch: expect.objectContaining({ kind: "size" }),
      }),
    ]);
    expect(originals.checkedAt).toBeNull();
  });

  it("finds a changed file of the same size only by reading it, and remembers when it read everything", async () => {
    // Given: A has new content of the same size
    const { sourceA } = seed();
    writeFileSync(sourceA.originalPath, "TON-A");
    expect(getProjectOriginals(store).atRisk).toEqual([]);

    // When
    const seen: number[] = [];
    const originals = await checkProjectOriginals(store, { onProgress: (done) => seen.push(done) });

    // Then
    expect(originals.atRisk).toEqual([
      expect.objectContaining({ sourceId: sourceA.id, state: "changed", mismatch: { kind: "checksum" } }),
    ]);
    expect(originals.folders.every((originalsFolder) => originalsFolder.uncheckedCount === 0)).toBe(true);
    expect(originals.checkedAt).toMatch(/^\d{4}-\d\d-\d\dT/);
    expect(seen.at(-1)).toBe(5);
  });

  it("searches a folder only for the originals stored in one folder when asked to", async () => {
    // Given: everything was moved, but only the folder “markt” is meant
    const { sourceA, sourceC } = seed();
    mkdirSync(join(folder, "neu"));
    for (const source of [sourceA, sourceC]) {
      writeFileSync(join(folder, "neu", source.fileName), source.fileName === "A.wav" ? "ton-a" : "ton-c");
      rmSync(source.originalPath);
    }
    const inMarkt = getAllSources(store).filter((source) => source.originalPath.startsWith(join(folder, "markt")));

    // When
    const result = await searchOriginalsAmong(store, inMarkt, join(folder, "neu"));

    // Then: A is linked again, C stays where it was stored
    expect(result.relinked.map((found) => found.label)).toEqual([sourceA.label]);
    expect(store.getSource(sourceC.id).originalPath).toBe(join(folder, "verein", "C.wav"));
  });
});

describe("taking a changed file as the new original", () => {
  it("takes over size and checksum as one step that can be undone", async () => {
    // Given
    const { first, sourceC } = seed();
    writeFileSync(sourceC.originalPath, "ton-c, neu geschnitten");

    // When
    const sessionId = await acceptNewVersion(store, sourceC.id);

    // Then
    expect(sessionId).not.toBe(first.id);
    expect(store.getSource(sourceC.id)).toMatchObject({
      sizeBytes: 22,
      sha256: computeSha256("ton-c, neu geschnitten"),
    });
    expect(getProjectOriginals(store).atRisk).toEqual([]);
    expect(store.history.getChangeLog({ limit: 1 })[0]!.label).toBe("Neue Fassung einer Originaldatei übernommen");

    // When: undone, then the file counts as changed again
    store.history.undo();
    expect(getProjectOriginals(store).atRisk).toEqual([
      expect.objectContaining({ sourceId: sourceC.id, state: "changed" }),
    ]);
  });

  it("says so when the file is not there", async () => {
    const { sourceB } = seed();
    rmSync(sourceB.originalPath);
    await expect(acceptNewVersion(store, sourceB.id)).rejects.toMatchObject({
      code: "main/originals.originalUnreachable",
    });
  });
});

/** Made-up project: two sessions, each with its own folder, and diary scans of both in a shared folder. */
function seed() {
  const first = store.addSession({ title: "Markt", date: "2026-09-07", place: "", extra: {} });
  const second = store.addSession({ title: "Verein", date: "2026-09-10", place: "", extra: {} });
  const add = (sessionId: string, folderName: string, fileName: string, content: string) => {
    mkdirSync(join(folder, folderName), { recursive: true });
    const originalPath = join(folder, folderName, fileName);
    writeFileSync(originalPath, content);
    const sourceKind = fileName.endsWith(".jpg") ? "diary" : "audio";
    return store.addSource({
      sessionId,
      deviceId: null,
      sourceKind,
      fileName,
      originalPath,
      sizeBytes: Buffer.byteLength(content),
      sha256: computeSha256(content),
      durationMs: null,
      metadata: {},
    });
  };
  return {
    first,
    second,
    sourceA: add(first.id, "markt", "A.wav", "ton-a"),
    sourceB: add(first.id, "markt", "B.wav", "ton-b"),
    sourceC: add(second.id, "verein", "C.wav", "ton-c"),
    page1: add(first.id, "tagebuch", "S1.jpg", "seite-1"),
    page2: add(second.id, "tagebuch", "S2.jpg", "seite-2"),
  };
}

function computeSha256(content: string) {
  return createHash("sha256").update(content).digest("hex");
}
