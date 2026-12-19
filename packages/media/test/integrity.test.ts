/**
 * Checking originals, finding moved ones again and the check before the export (`packages/media/src/integrity.ts`),
 * with small text files instead of recordings.
 */
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Source } from "@feldspur/core";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import {
  checkSources,
  exportVerdict,
  findOriginals,
  HashCache,
  getQuickFileCheck,
  verifyOriginal,
} from "../src/integrity.ts";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "feldspur-integrity-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

/** Create an invented file and describe it as a source, as collecting would. */
function createSource(name: string, content: string, kind: Source["kind"] = "audio", subfolder = "aufnahmen"): Source {
  mkdirSync(join(dir, subfolder), { recursive: true });
  const path = join(dir, subfolder, name);
  writeFileSync(path, content);
  return {
    id: `id-${name}`,
    sessionId: "s",
    deviceId: null,
    label: name.slice(0, 4),
    kind,
    title: "",
    originalPath: path,
    fileName: name,
    sizeBytes: Buffer.byteLength(content),
    sha256: createHash("sha256").update(content).digest("hex"),
    durationMs: null,
    metadata: {},
    importedAt: new Date().toISOString(),
    partOf: null,
    continuesSourceId: null,
    volumeMode: "auto",
    volumeManualGainDb: 0,
    isVolumeCompressed: true,
    firstPage: null,
    pageSpread: false,
    role: "timeline",
    contextOrder: null,
    contextMade: "",
  };
}

describe("Checking originals", () => {
  it("distinguishes unchanged, changed, missing and not checkable", async () => {
    // Given: five originals: unchanged, same size with different content, longer, deleted, replaced by a folder
    const ok = createSource("ok.wav", "aaaa");
    const sameSize = createSource("gleich.wav", "bbbb");
    writeFileSync(sameSize.originalPath, "cccc"); // same size, different content
    const grown = createSource("laenger.wav", "dddd");
    writeFileSync(grown.originalPath, "dddddd");
    const gone = createSource("weg.wav", "eeee");
    rmSync(gone.originalPath);
    const folder = createSource("ordner.wav", "ffff");
    rmSync(folder.originalPath);
    mkdirSync(folder.originalPath);

    // When: checked quickly (size only), then only the size change and the missing one stand out
    expect(getQuickFileCheck(ok).state).toBe("unchecked");
    expect(getQuickFileCheck(sameSize).state).toBe("unchecked"); // not detectable without checksum
    expect(getQuickFileCheck(grown).state).toBe("changed");
    expect(getQuickFileCheck(gone).state).toBe("missing");

    // When: checked with checksum, then every case is detected
    const cache = new HashCache();
    const checks = await checkSources([ok, sameSize, grown, gone, folder], { cache });
    expect(checks.map((check) => check.state)).toEqual(["ok", "changed", "changed", "missing", "unreadable"]);
    expect(checks.map((check) => check.mismatch)).toEqual([
      null,
      { kind: "checksum" },
      { kind: "size", found: 6, expected: 4 },
      { kind: "notFound" },
      { kind: "notAFile" },
    ]);
    // Then: the quick check knows the result afterwards without reading again
    expect(getQuickFileCheck(ok, cache).state).toBe("ok");
    expect(getQuickFileCheck(sameSize, cache).state).toBe("changed");
  });

  it("accepts a file only with a matching checksum", async () => {
    // Given: an original, a foreign file and a real copy
    const original = createSource("A.wav", "original");
    writeFileSync(join(dir, "fremd.wav"), "anderer");
    writeFileSync(join(dir, "kopie.wav"), "original");
    // Then: only the copy is accepted, a missing file is not
    expect(await verifyOriginal(original, join(dir, "fremd.wav"))).toEqual({
      ok: false,
      reason: { kind: "size", found: 7, expected: 8 },
    });
    expect(await verifyOriginal(original, join(dir, "kopie.wav"))).toMatchObject({ ok: true });
    expect(await verifyOriginal(original, join(dir, "gibtsnicht.wav"))).toEqual({
      ok: false,
      reason: { kind: "notFound" },
    });
  });
});

describe("Finding moved originals again", () => {
  it("finds moved and renamed files, rejects other files of the same name", async () => {
    // Given: one original moved, one renamed in a subfolder, one replaced by a different file of the same name
    const moved = createSource("ZOOM0004.WAV", "ton-vom-markt");
    const renamed = createSource("C0012.MP4", "video-vom-markt");
    const wrong = createSource("IMG_0231.jpg", "foto-original", "photo");
    mkdirSync(join(dir, "new", "tief"), { recursive: true });
    renameSync(moved.originalPath, join(dir, "new", "zoom0004.wav"));
    renameSync(renamed.originalPath, join(dir, "new", "tief", "Markt_Video.mp4"));
    rmSync(wrong.originalPath);
    writeFileSync(join(dir, "new", "IMG_0231.jpg"), "foto-bearbeit"); // same name, same size, different content
    writeFileSync(join(dir, "new", ".versteckt"), "ton-vom-markt");

    // When: the new folder is searched
    const found = await findOriginals([moved, renamed, wrong], join(dir, "new"));
    // Then: the first two are found, the one with the same name is rejected
    expect(found.found).toEqual([
      { sourceId: moved.id, path: join(dir, "new", "zoom0004.wav") },
      { sourceId: renamed.id, path: join(dir, "new", "tief", "Markt_Video.mp4") },
    ]);
    expect(found.rejected).toEqual([
      { sourceId: wrong.id, path: join(dir, "new", "IMG_0231.jpg"), reason: { kind: "checksum" } },
    ]);
    expect(found.truncated).toBe(false);
  });

  it("does not assign two identical files to both sources and stops at maxFiles", async () => {
    // Given: two sources with the same content, only one file lies in the new folder
    const sourceA = createSource("a.wav", "gleich", "audio", "x");
    const sourceB = createSource("b.wav", "gleich", "audio", "y");
    rmSync(sourceA.originalPath);
    rmSync(sourceB.originalPath);
    mkdirSync(join(dir, "new"));
    writeFileSync(join(dir, "new", "a.wav"), "gleich");
    // When: searched, then the file belongs to only one source
    const found = await findOriginals([sourceA, sourceB], join(dir, "new"));
    expect(found.found).toEqual([{ sourceId: sourceA.id, path: join(dir, "new", "a.wav") }]);

    // When: more files than maxFiles lie in the folder, then the search is reported as truncated
    for (let index = 0; index < 5; index++) writeFileSync(join(dir, "new", `f${index}.txt`), "x");
    expect((await findOriginals([sourceA], join(dir, "new"), { maxFiles: 3 })).truncated).toBe(true);
  });
});

describe("Check before the export", () => {
  it("blocks only when a needed file is missing; changes warn", () => {
    // Given: audio missing, photo fine, GPS missing, one audio changed
    const audio = createSource("a.wav", "1");
    const photo = createSource("f.jpg", "2", "photo");
    const gps = createSource("g.gpx", "3", "gps");
    const changed = createSource("c.wav", "4");
    const checks = [
      { sourceId: audio.id, state: "missing" as const, mismatch: null },
      { sourceId: photo.id, state: "ok" as const, mismatch: null },
      { sourceId: gps.id, state: "missing" as const, mismatch: null },
      { sourceId: changed.id, state: "changed" as const, mismatch: null },
    ];
    const all = [audio, photo, gps, changed];
    // When: with montage video, then the missing audio blocks; GPS and change only warn
    const withVideo = exportVerdict(all, checks, { video: true });
    expect(withVideo.blocking.map((check) => check.sourceId)).toEqual([audio.id]);
    expect(withVideo.warnings.map((check) => check.sourceId)).toEqual([gps.id, changed.id]);
    // When: without montage video, then the audio does not block, but a missing photo does
    expect(exportVerdict(all, checks, { video: false }).blocking).toEqual([]);
    const missingPhoto = [{ sourceId: photo.id, state: "missing" as const, mismatch: null }];
    expect(exportVerdict(all, missingPhoto, { video: false }).blocking).toHaveLength(1);
  });
});
