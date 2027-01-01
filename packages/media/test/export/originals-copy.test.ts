/**
 * Copying originals into the session's export folder and checking the folder later (issue #208,
 * `packages/media/src/export/writing/originals-copy.ts`, wired into `packages/media/src/export/export.ts`).
 */
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectStore, type Device, type Source } from "@feldspur/core";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { exportSession } from "../../src/export/export.ts";
import { getProjectFileName } from "../../src/export/export-names.ts";
import { applyImport, scanPaths } from "../../src/import/import.ts";
import { hasFFmpeg, makePhoto } from "../fixtures.ts";
import { MANIFEST_NAME, README_NAME, RO_CRATE_NAME } from "../../src/dataset/dataset.shared.ts";
import { copyOriginals, parseManifest, planOriginals, verifyFolder } from "../../src/export/writing/originals-copy.ts";
import { getFileStampText } from "../../src/export/last-export/export-keep.ts";

let folder: string;
beforeAll(() => {
  folder = mkdtempSync(join(tmpdir(), "feldspur-originals-"));
});
afterAll(() => rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));

describe("Copy plan", () => {
  it("creates one folder per device and puts the short label before the file name", () => {
    // Given: two cards with the same file name, a device with special characters and a source without device
    const plan = planOriginals(
      [
        createSource("A1", "C0001.MP4", "k1"),
        createSource("B1", "C0001.MP4", "k2"),
        createSource("C1", "notiz.jpg", "t"),
        createSource("D1", "zettel.jpg", null),
      ],
      [createDevice("k1", "Kamera"), createDevice("k2", "kamera"), createDevice("t", "Ton: Zoom/H5")],
    );
    // Then: the two C0001.MP4 do not collide, and no path contains “:” or a second separator
    expect(plan.map((copy) => copy.path)).toEqual([
      "Originale/Kamera/A1_C0001.MP4",
      "Originale/kamera_2/B1_C0001.MP4",
      "Originale/Ton_Zoom_H5/C1_notiz.jpg",
      "Originale/Ohne_Gerät/D1_zettel.jpg",
    ]);
  });
});

describe("Copy plan with very long names", () => {
  it("shortens the name and keeps the extension", () => {
    const [plannedCopy] = planOriginals([createSource("L1", `${"sehr-lang-".repeat(20)}.wav`, null)], []);
    const name = plannedCopy!.path.split("/").at(-1)!;
    expect(name.length).toBeLessThanOrEqual(120);
    expect(name).toMatch(/^L1_sehr-lang-.*\.wav$/);
  });
});

describe("Copying", () => {
  it("does not touch an original that itself already lies in the place of the copy", async () => {
    // Given: the project from the session's export folder is open, the copy in “Originale” is now the original
    const out = join(folder, "self");
    const plannedSource = createSource("V5", "clip.mp4", null, "unersetzlich");
    const plan = planOriginals([plannedSource], []);
    const dest = join(out, ...plan[0]!.path.split("/"));
    mkdirSync(join(dest, ".."), { recursive: true });
    writeFileSync(dest, "unersetzlich");
    // When: exported into the same folder without the file having belonged to a last export
    const result = await copyOriginals(out, [
      { source: { ...plannedSource, originalPath: dest }, path: plan[0]!.path },
    ]);
    // Then: it counts as a copy and is untouched
    expect(result).toEqual({ files: [plan[0]!.path], kept: [plan[0]!.path], missing: [] });
    expect(readFileSync(dest, "utf8")).toBe("unersetzlich");
  });

  it("copies, re-reads every copy and reports progress up to twice the size", async () => {
    const plannedSource = createSource("V1", "clip.mp4", "k", "x".repeat(3000));
    const out = createOutFolder("kopie");
    const seen: [number, number][] = [];
    const result = await copyOriginals(out, planOriginals([plannedSource], [createDevice("k", "Kamera")]), {
      onProgress: (bytesDone, bytesTotal) => seen.push([bytesDone, bytesTotal]),
    });
    expect(result).toEqual({ files: ["Originale/Kamera/V1_clip.mp4"], kept: [], missing: [] });
    expect(readFileSync(join(out, "Originale", "Kamera", "V1_clip.mp4"), "utf8")).toBe("x".repeat(3000));
    expect(seen.at(-1)).toEqual([6000, 6000]);
  });

  it("on re-export leaves copies of the same size in place that belonged to the last export", async () => {
    const plannedSource = createSource("V2", "clip.mp4", "k");
    const plan = planOriginals([plannedSource], [createDevice("k", "Kamera")]);
    const out = createOutFolder("erneut");
    await copyOriginals(out, plan);
    const dest = join(out, "Originale", "Kamera", "V2_clip.mp4");
    const before = statSync(dest).mtimeMs;
    // When: exported once more, with the copy in the last export
    const result = await copyOriginals(out, plan, { previousFiles: [plan[0]!.path] });
    // Then: it stays in place
    expect(result.kept).toEqual([plan[0]!.path]);
    expect(statSync(dest).mtimeMs).toBe(before);
    // When: the file did not belong to the last export, then it is written anew
    expect((await copyOriginals(out, plan)).kept).toEqual([]);
  });

  it("aborts and removes the copy if it does not match the checksum from collecting", async () => {
    // Given: the original has changed since collecting
    const plannedSource = createSource("V3", "clip.mp4", null);
    writeFileSync(plannedSource.originalPath, "changed");
    const out = createOutFolder("falsch");
    await expect(copyOriginals(out, planOriginals([plannedSource], []))).rejects.toMatchObject({
      code: "media/originals-copy.copyMismatch",
    });
    expect(existsSync(join(out, "Originale", "Ohne_Gerät", "V3_clip.mp4"))).toBe(false);
  });

  it("copies anew if the file in the folder has the same size but other content", async () => {
    // Given: a copy of the last export; since then another recording of the same name and length was collected
    const out = createOutFolder("gleich-gross");
    const plan = planOriginals([createSource("V6", "clip.mp4", null, "Aufnahme A")], []);
    await copyOriginals(out, plan);
    const nextPlan = planOriginals([createSource("V6", "clip.mp4", null, "Aufnahme B")], []);
    expect(nextPlan[0]!.path).toBe(plan[0]!.path);
    // When: exported again
    const result = await copyOriginals(out, nextPlan, { previousFiles: [plan[0]!.path] });
    // Then: the folder has the new recording
    expect(result.kept).toEqual([]);
    expect(readFileSync(join(out, ...plan[0]!.path.split("/")), "utf8")).toBe("Aufnahme B");
  });

  it("keeps a valid copy even if its original is not there now", async () => {
    // Given: a copy of the last export; the card with the original is unplugged
    const plannedSource = createSource("V7", "clip.mp4", null);
    const plan = planOriginals([plannedSource], []);
    const out = createOutFolder("karte-fehlt");
    await copyOriginals(out, plan);
    rmSync(plannedSource.originalPath);
    // When: exported again, then the copy still counts
    const result = await copyOriginals(out, plan, { previousFiles: [plan[0]!.path] });
    expect(result).toEqual({ files: [plan[0]!.path], kept: [plan[0]!.path], missing: [] });
    // When: every copy is to be made anew. Then: this one cannot be, and still counts
    const resultOfRewriting = await copyOriginals(out, plan, { previousFiles: [plan[0]!.path], copyAllAnew: true });
    expect(resultOfRewriting).toEqual(result);
  });

  it("skips a missing original and names it", async () => {
    const plannedSource = createSource("V4", "weg.mp4", null);
    rmSync(plannedSource.originalPath);
    const result = await copyOriginals(join(folder, "fehlt"), planOriginals([plannedSource], []));
    expect(result.files).toEqual([]);
    expect(result.missing.map((source) => source.label)).toEqual(["V4"]);
  });
});

describe("Checking a folder", () => {
  /** A folder with a checksum list over two files, one of them in a subfolder. */
  function createFolder(name: string): string {
    const folderPath = join(folder, name);
    mkdirSync(join(folderPath, "Originale", "Kamera"), { recursive: true });
    writeFileSync(join(folderPath, "a.docx"), "eins");
    writeFileSync(join(folderPath, "Originale", "Kamera", "A1_c.mp4"), "zwei");
    writeFileSync(
      join(folderPath, MANIFEST_NAME),
      `${computeSha256("eins")}  a.docx\n${computeSha256("zwei")}  Originale/Kamera/A1_c.mp4\n`,
    );
    return folderPath;
  }

  it("reports an unchanged folder and ignores system files", async () => {
    const folderPath = createFolder("heil");
    writeFileSync(join(folderPath, ".DS_Store"), "");
    expect(await verifyFolder(folderPath)).toEqual({
      folder: folderPath,
      listedFileCount: 2,
      unchangedFileCount: 2,
      missingFileNames: [],
      changedFileNames: [],
      unlistedFileNames: [],
    });
  });

  it("counts missing, changed and added files separately", async () => {
    const folderPath = createFolder("beschaedigt");
    rmSync(join(folderPath, "a.docx"));
    writeFileSync(join(folderPath, "Originale", "Kamera", "A1_c.mp4"), "zwei!");
    writeFileSync(join(folderPath, "notiz.txt"), "later");
    const folderCheck = await verifyFolder(folderPath);
    expect(folderCheck).toMatchObject({
      listedFileCount: 2,
      unchangedFileCount: 0,
      missingFileNames: ["a.docx"],
      changedFileNames: ["Originale/Kamera/A1_c.mp4"],
    });
    expect(folderCheck.unlistedFileNames).toEqual(["notiz.txt"]);
  });

  it("finds files whose names a detour over a Mac has decomposed (umlauts as NFD)", async () => {
    // Given: the list names the files composed (NFC), the folder has them decomposed
    const folderPath = join(folder, "zerlegt");
    const deviceFolder = join(folderPath, "Originale", "Ohne_Gerät".normalize("NFD"));
    mkdirSync(deviceFolder, { recursive: true });
    writeFileSync(join(deviceFolder, "F-001_a.jpg"), "eins");
    writeFileSync(join(folderPath, "Märkte.txt".normalize("NFD")), "later");
    const listedPath = "Originale/Ohne_Gerät/F-001_a.jpg".normalize("NFC");
    writeFileSync(join(folderPath, MANIFEST_NAME), `${computeSha256("eins")}  ${listedPath}\n`);
    // When, Then: only what was really added is noted
    expect(await verifyFolder(folderPath)).toMatchObject({
      unchangedFileCount: 1,
      missingFileNames: [],
      changedFileNames: [],
      unlistedFileNames: ["Märkte.txt".normalize("NFD")],
    });
  });

  it("says when the checksum list is missing", async () => {
    mkdirSync(join(folder, "without-list"));
    await expect(verifyFolder(join(folder, "without-list"))).rejects.toMatchObject({
      code: "media/originals-copy.noManifest",
    });
  });

  it("reads the list in sha256sum's binary format too", () => {
    expect(parseManifest(`${"A".repeat(64)} *x y.mp4\r\nKommentar\n`)).toEqual([
      { sha: "a".repeat(64), path: "x y.mp4" },
    ]);
  });
});

describe.skipIf(!hasFFmpeg())("Export with originals", () => {
  let store: ProjectStore;
  let sessionId: string;

  // Given: a session with two photos
  beforeAll(async () => {
    const raw = join(folder, "fotos");
    mkdirSync(raw);
    makePhoto(join(raw, "IMG_20260914_101630.jpg"), "0x8a4fbf");
    makePhoto(join(raw, "IMG_20260914_102000.jpg"), "0x2f6b3a");
    store = ProjectStore.open(":memory:");
    sessionId = store.addSession({ title: "Testmarkt", date: "2026-09-14", place: "Marktplatz" }).id;
    applyImport(store, sessionId, await scanPaths([raw]));
  });
  afterAll(() => store?.close());

  it("puts the copies into the folder, names them in LIESMICH, metadata and checksum list", async () => {
    // When: exported with originals, LIESMICH, metadata and checksum list
    const out = createOutFolder("ausgabe");
    const result = await exportSession(store, sessionId, out, {
      video: false,
      originals: true,
      readme: true,
      roCrate: true,
      manifest: true,
    });
    // Then: the copies come after the files that are always included, and lie in the folder
    const copies = result.files.filter((file) => file.startsWith("Originale/"));
    expect(copies).toHaveLength(2);
    expect(result.files.slice(3, 5)).toEqual(copies);
    for (const source of store.listSources(sessionId))
      expect(copies.some((copy) => copy.endsWith(`/${source.label}_${source.fileName}`))).toBe(true);
    // And: the LIESMICH sums them up in one entry
    const readme = readFileSync(join(out, README_NAME), "utf8");
    expect(readme).toContain("<dt>Originale/</dt>");
    expect(readme).not.toContain(`<dt>${copies[0]}</dt>`);
    // And: the metadata lists every copy as a file in the dataset
    const crate = JSON.parse(readFileSync(join(out, RO_CRATE_NAME), "utf8")) as { "@graph": { "@id": string }[] };
    const ids = crate["@graph"].map((node) => node["@id"]);
    expect(ids).toContain("Originale/");
    for (const content of copies) expect(ids).toContain(content);
    // And: the project file lies next to them as a copy, can be opened and names the LIESMICH
    const project = getProjectFileName(store);
    expect(project).toBe("Projekt.feldspur");
    expect(result.files).toContain(project);
    // A copy of it is opened: opening writes into the file, the check below should see it unchanged.
    copyFileSync(join(out, project), join(folder, "geoeffnet.feldspur"));
    const openedProjectCopy = ProjectStore.open(join(folder, "geoeffnet.feldspur"));
    expect(openedProjectCopy.listSessions().map((session) => session.title)).toEqual(["Testmarkt"]);
    openedProjectCopy.close();
    expect(readme).toContain(`<dt>${project}</dt><dd>Projektdatei:`);
    // And: the checksum list covers it, “Ordner prüfen” (check folder) finds everything unchanged
    const folderCheck = await verifyFolder(out);
    expect(folderCheck).toMatchObject({
      listedFileCount: result.files.length - 1,
      missingFileNames: [],
      changedFileNames: [],
      unlistedFileNames: [],
    });
  });

  it("lists originals, Resolve file and project file in the file list during the export (#199)", async () => {
    // When: exported with originals, Resolve file, LIESMICH and checksum list
    const out = createOutFolder("liste");
    let last: { name: string; state: string }[] = [];
    const result = await exportSession(store, sessionId, out, {
      video: false,
      originals: true,
      resolve: true,
      readme: true,
      manifest: true,
      onFiles: (list) => (last = list),
    });
    // Then: the last list covers exactly the result, copies and project file summed up under “Originale/”
    const isSummedUp = (fileName: string) =>
      fileName.startsWith("Originale/") || fileName === getProjectFileName(store);
    const expanded = last.flatMap((file) =>
      file.name === "Originale/" ? result.files.filter(isSummedUp) : [file.name],
    );
    expect(expanded).toEqual(result.files);
    expect(result.files).toContain(getProjectFileName(store));
    expect(last.some((file) => file.name.endsWith(".fcpxml"))).toBe(true);
    // And: everything is done (freshly copied, not taken over)
    expect(last.every((file) => file.state === "done")).toBe(true);
  });

  it("removes the copies when exported again without originals", async () => {
    const out = createOutFolder("umschalten");
    const first = await exportSession(store, sessionId, out, { video: false, originals: true });
    const second = await exportSession(store, sessionId, out, { video: false, previousExport: first });
    expect(second.files.some((file) => file.startsWith("Originale/"))).toBe(false);
    expect(existsSync(join(out, "Originale"))).toBe(false);
    expect(existsSync(join(out, getProjectFileName(store)))).toBe(false);
  });

  it("notes the project file's copy as it lies there now, also when all copies of the originals stay", async () => {
    // Given: exported with originals and the project file
    const out = createOutFolder("projektdatei-stempel");
    const projectFileName = getProjectFileName(store);
    const first = await exportSession(store, sessionId, out, { video: false, originals: true });
    // When: exported again; the copies stay, the project file is copied anew
    let originalsState = "";
    const second = await exportSession(store, sessionId, out, {
      video: false,
      originals: true,
      previousExport: first,
      onFiles: (list) => (originalsState = list.find((file) => file.exportFileKind === "originals")!.state),
    });
    // Then: its stamp is that of the new copy, not of the one it replaced
    expect(originalsState).toBe("kept");
    expect(second.fileStamps[projectFileName]).toBe(getFileStampText(join(out, projectFileName)));
    expect(second.fileStamps[projectFileName]).not.toBe(first.fileStamps[projectFileName]);
  });

  it("leaves out the project file when the project folder stores it once for all", async () => {
    // Given: the session was already exported once into this folder with originals and project file
    const out = createOutFolder("in-project-folder");
    const first = await exportSession(store, sessionId, out, { video: false, originals: true });
    expect(first.files).toContain(getProjectFileName(store));
    // When: it is exported as part of a project folder (with originals, without its own project file)
    const second = await exportSession(store, sessionId, out, {
      video: false,
      originals: true,
      projectFile: false,
      previousExport: first,
    });
    // Then: the originals lie in the folder, the project file no longer does
    expect(second.files.filter((file) => file.startsWith("Originale/"))).toHaveLength(2);
    expect(second.files).not.toContain(getProjectFileName(store));
    expect(existsSync(join(out, getProjectFileName(store)))).toBe(false);
  });

  it("does not clear away copies that are meanwhile linked as originals", async () => {
    // Given: exported with originals, afterwards the copies in the folder are the sources' originals
    const out = createOutFolder("verknuepft");
    const first = await exportSession(store, sessionId, out, { video: false, originals: true });
    const copies = first.files.filter((file) => file.startsWith("Originale/"));
    for (const source of store.listSources(sessionId)) {
      const copiedPath = copies.find((copy) => copy.endsWith(`/${source.label}_${source.fileName}`))!;
      store.updateSource(source.id, { originalPath: join(out, ...copiedPath.split("/")) });
    }
    // When: exported again without originals
    await exportSession(store, sessionId, out, { video: false, previousExport: first });
    // Then: the files are still there
    for (const fileName of copies) expect(existsSync(join(out, ...fileName.split("/")))).toBe(true);
  });
});

/** An invented source with a real file on disk. */
function createSource(
  label: string,
  fileName: string,
  deviceId: string | null,
  content = `${label}:${fileName}`,
): Source {
  const raw = join(folder, "roh", label);
  mkdirSync(raw, { recursive: true });
  const originalPath = join(raw, fileName);
  writeFileSync(originalPath, content);
  return {
    label,
    fileName,
    deviceId,
    originalPath,
    sizeBytes: Buffer.byteLength(content),
    sha256: computeSha256(content),
  } as Source;
}

function computeSha256(content: string | Buffer) {
  return createHash("sha256").update(content).digest("hex");
}

/** The session's folder: the export has created it before it copies. */
function createOutFolder(name: string): string {
  const outFolder = join(folder, name);
  mkdirSync(outFolder, { recursive: true });
  return outFolder;
}
function createDevice(id: string, label: string) {
  return { id, label } as Device;
}
