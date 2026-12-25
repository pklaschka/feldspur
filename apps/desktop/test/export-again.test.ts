/**
 * “Ausgeben” (export) step, again into the same folder (`apps/desktop/src/main/export.ts`): old files are cleaned up,
 * the checksum list is correct, and two sessions do not get in each other's way. Needs ffmpeg, otherwise skipped.
 */
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { ProjectExportDefaults, ProjectStore } from "@feldspur/core";
import { applyImport, compareExport, getMethodsSummary, scanPaths } from "@feldspur/media";
import { afterAll, beforeAll, describe, expect, it, vi } from "vite-plus/test";
import { createXlsx } from "../../../packages/media/src/xlsx.ts";
import { hasFFmpeg, makeSyncVideo } from "../../../packages/media/test/fixtures.ts";
import { openExportWindow } from "./fake-webcontents.ts";
import { createExportDir } from "./export-dir.ts";
import { fakePowerSaveBlocker } from "./power-blocker.ts";

const userData = mkdtempSync(join(tmpdir(), "feldspur-userdata-"));
vi.mock("electron", () => ({
  app: { getPath: () => userData },
  ipcMain: { on: () => {}, handle: () => {} },
  powerSaveBlocker: fakePowerSaveBlocker(),
  shell: { showItemInFolder: () => {} },
}));
const { runSessionExport } = await import("../src/main/export.ts");
const { showAllowedPathInFolder } = await import("../src/main/paths-to-show.ts");
const { abortExport } = await import("../src/main/export-run.ts");
const { setWindow } = await import("../src/main/state.ts");
const { getExportSettings } = await import("../src/main/export-settings.ts");

/** Checks the checksum list like `sha256sum -c`: name → does the checksum match? */
function checkManifest(dir: string): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const line of readFileSync(join(dir, "manifest-sha256.txt"), "utf8").trim().split("\n")) {
    const [sum, name] = line.split("  ");
    out[name!] =
      createHash("sha256")
        .update(readFileSync(join(dir, name!)))
        .digest("hex") === sum;
  }
  return out;
}

describe.skipIf(!hasFFmpeg())("Erneut ausgeben", () => {
  let dir: string;
  let raw: string;
  let store: ProjectStore;
  const ALL = ProjectExportDefaults.parse({ video: false, roCrate: false });

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "feldspur-again-"));
    raw = join(dir, "roh");
    mkdirSync(raw);
    makeSyncVideo(join(raw, "C0001.MP4"), { seconds: 4, creationTime: "2026-09-14T08:18:47.000000Z" });
    store = ProjectStore.open(":memory:");
  });
  afterAll(() => {
    store?.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    rmSync(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });

  const createSession = async (title: string, date = "2026-09-14") => {
    const id = store.addSession({ title, date, extra: {} }).id;
    applyImport(store, id, await scanPaths([raw]));
    return id;
  };
  const exportTo = async (id: string, out: string, settings: ProjectExportDefaults) => {
    const { webContents } = openExportWindow(setWindow);
    const job = { store, webContents, sessionId: id, targetExportDir: out, options: { settings } };
    const outcome = await runSessionExport(job);
    if (outcome.kind !== "written") throw new Error(`no export: ${JSON.stringify(outcome)}`);
    const { dir: sessionExportDir, formerSessionExportDir } = outcome;
    return { dir: sessionExportDir, formerSessionExportDir, files: store.getExportRecord(id)!.files };
  };

  it.each`
    deselected                             | gone
    ${{ manifest: false }}                 | ${["manifest-sha256.txt"]}
    ${{ readme: false, changeLog: false }} | ${["LIESMICH.html", "2026-09-14_Weniger-Dateien-2_Aenderungsprotokoll.csv"]}
  `(
    "cleans up files of the last export that are not produced this time: $gone (#227)",
    async ({ deselected, gone }) => {
      // Given: a session, exported with all records, and a foreign file in the same folder
      const id = await createSession(`Weniger Dateien ${gone.length}`);
      const out = createExportDir(dir, `weniger-${gone.length}`);
      const first = await exportTo(id, out, ALL);
      for (const fileName of gone) expect(first.files).toContain(fileName);
      writeFileSync(join(first.dir, "eigene-notiz.txt"), "stays");
      // When: exported again into the same folder without these parts
      const again = await exportTo(id, out, { ...ALL, ...deselected });
      // Then: exactly the new files are in the folder, plus the foreign file
      expect(again.dir).toBe(first.dir);
      expect(readdirSync(again.dir).sort()).toEqual([...again.files, "eigene-notiz.txt"].sort());
      for (const fileName of gone) expect(readdirSync(again.dir)).not.toContain(fileName);
      // And: the checksum list (where there is one) is correct for every file
      if (again.files.includes("manifest-sha256.txt"))
        expect(Object.values(checkManifest(again.dir)).every(Boolean)).toBe(true);
    },
  );

  it("also cleans up after a cancelled export (#227)", async () => {
    // Given: an export with all records; the next one into the same folder is cancelled during the video
    const id = await createSession("Abbruch");
    const out = createExportDir(dir, "abbruch");
    const first = await exportTo(id, out, ALL);
    const { webContents } = openExportWindow(setWindow, (exportRun) => {
      if (exportRun?.exportProgress?.step === "montageVideo") abortExport();
    });
    const settings = { ...ALL, video: true };
    const job = { store, webContents, sessionId: id, targetExportDir: out, options: { settings } };
    expect(await runSessionExport(job)).toMatchObject({ kind: "cancelled", targetExportDir: out });
    expect(store.getExportRecord(id)).toMatchObject({ isIncomplete: true });
    // When: afterwards exported without LIESMICH and checksum list
    const again = await exportTo(id, out, { ...ALL, readme: false, manifest: false });
    // Then: LIESMICH and checksum list of the first export are no longer in the folder
    expect(again.dir).toBe(first.dir);
    expect(readdirSync(again.dir).sort()).toEqual(again.files.sort());
  });

  it("leaves a folder of the person's own with the same name alone", async () => {
    // Given: in the export folder lies a folder named like the session's, with the person's files, one of them called
    // like a file of every export
    const id = await createSession("Eigenes", "2026-09-21");
    const out = createExportDir(dir, "eigenes");
    const ownDir = join(out, "2026-09-21_Eigenes");
    mkdirSync(ownDir, { recursive: true });
    writeFileSync(join(ownDir, "LIESMICH.html"), "my own");
    // When: exported, twice
    const first = await exportTo(id, out, ALL);
    const again = await exportTo(id, out, ALL);
    // Then: the export has a folder of its own, and the person's is as before
    expect(basename(first.dir)).toBe("2026-09-21_Eigenes (2)");
    expect(again.dir).toBe(first.dir);
    expect(readdirSync(ownDir)).toEqual(["LIESMICH.html"]);
    expect(readFileSync(join(ownDir, "LIESMICH.html"), "utf8")).toBe("my own");
  });

  it("leaves the export of another project with the same date and title alone", async () => {
    // Given: a colleague's project has exported a session of the same day and title into the shared folder, with
    // files this export does not write
    const out = createExportDir(dir, "gemeinsam");
    const colleagueStore = ProjectStore.open(":memory:");
    const colleagueSessionId = colleagueStore.addSession({ title: "Gemeinsam", date: "2026-09-23", extra: {} }).id;
    applyImport(colleagueStore, colleagueSessionId, await scanPaths([raw]));
    const { webContents } = openExportWindow(setWindow);
    const colleagueOutcome = await runSessionExport({
      store: colleagueStore,
      webContents,
      sessionId: colleagueSessionId,
      targetExportDir: out,
      options: { settings: ALL },
    });
    colleagueStore.close();
    const colleagueDir = join(out, "2026-09-23_Gemeinsam");
    expect(colleagueOutcome).toMatchObject({ kind: "written", dir: colleagueDir });
    const readFolder = () =>
      Object.fromEntries(
        readdirSync(colleagueDir).map((name) => [name, readFileSync(join(colleagueDir, name), "hex")]),
      );
    const colleagueFiles = readFolder();
    // When: exported here, twice, without what the colleague chose
    const id = await createSession("Gemeinsam", "2026-09-23");
    const settings = { ...ALL, readme: false, manifest: false, changeLog: false };
    const first = await exportTo(id, out, settings);
    const again = await exportTo(id, out, settings);
    // Then
    expect(basename(first.dir)).toBe("2026-09-23_Gemeinsam (2)");
    expect(again.dir).toBe(first.dir);
    expect(readFolder()).toEqual(colleagueFiles);
  });

  it("no longer writes into its own folder once another project's export lies there", async () => {
    // Given: an export, whose folder was then replaced by that of another project
    const id = await createSession("Vertauscht", "2026-09-24");
    const out = createExportDir(dir, "vertauscht");
    const first = await exportTo(id, out, ALL);
    const variablesPath = join(first.dir, "2026-09-24_Vertauscht_Variablen.xlsx");
    const otherVariables = createXlsx([["Ort"]], "Tabelle1", [{ name: "Feldspur-Einsatz", value: "another session" }]);
    writeFileSync(variablesPath, otherVariables);
    // When
    const again = await exportTo(id, out, ALL);
    // Then
    expect(basename(again.dir)).toBe("2026-09-24_Vertauscht (2)");
    expect(readFileSync(variablesPath).equals(otherVariables)).toBe(true);
  });

  it("goes on in the folder of an export from up to v0.5.0, which does not say whose it is", async () => {
    // Given: a folder with the document variables of such an export, which the project no longer remembers
    const id = await createSession("Ohne Kennung", "2026-09-25");
    const out = createExportDir(dir, "ohne-kennung");
    const oldDir = join(out, "2026-09-25_Ohne-Kennung");
    mkdirSync(oldDir);
    writeFileSync(join(oldDir, "2026-09-25_Ohne-Kennung_Variablen.xlsx"), createXlsx([["Ort"]]));
    // Then
    expect((await exportTo(id, out, ALL)).dir).toBe(oldDir);
  });

  it("leaves the folder an export from before v0.6 made and writes a new one next to it", async () => {
    // Given: an export whose folder has the old name
    const id = await createSession("Damals", "2026-09-22");
    const out = createExportDir(dir, "frueher");
    const first = await exportTo(id, out, ALL);
    const oldDir = join(out, "Feldtag_2026-09-22_Früher");
    renameSync(first.dir, oldDir);
    store.saveExportRecord({ ...store.getExportRecord(id)!, dir: oldDir });
    store.updateSession(id, { title: "Früher" });
    const oldFileNames = readdirSync(oldDir).sort();
    // When
    const again = await exportTo(id, out, ALL);
    // Then
    expect(basename(again.dir)).toBe("2026-09-22_Früher");
    expect(readdirSync(oldDir).sort()).toEqual(oldFileNames);
    // And: the outcome names the old folder, once
    expect(again.formerSessionExportDir).toBe(oldDir);
    expect(() => showAllowedPathInFolder(oldDir)).not.toThrow();
    expect(() => showAllowedPathInFolder(out)).toThrow("unexpected");
    expect((await exportTo(id, out, ALL)).formerSessionExportDir).toBeNull();
    // And: a folder chosen for one time leaves nothing next to it
    const otherOut = createExportDir(dir, "frueher-anderswo");
    expect((await exportTo(id, otherOut, ALL)).formerSessionExportDir).toBeNull();
  });

  it("exports two sessions with the same date and title into separate folders (#230)", async () => {
    // Given: two sessions “Doppelt” on the same day; the second one writes “Doppelt?”, which becomes the same in the
    // file name
    const one = await createSession("Doppelt", "2026-09-20");
    const two = await createSession("Doppelt?", "2026-09-20");
    const out = createExportDir(dir, "doppelt");
    // When: both are exported into the same folder
    const firstOutcome = await exportTo(one, out, ALL);
    const secondOutcome = await exportTo(two, out, ALL);
    // Then: each lies in its own folder, and neither has overwritten the other's files
    expect(basename(firstOutcome.dir)).toBe("2026-09-20_Doppelt");
    expect(basename(secondOutcome.dir)).toBe("2026-09-20_Doppelt-2");
    // And: the files are named like the folder, so that MAXQDA can tell the documents apart
    expect(secondOutcome.files).toContain("2026-09-20_Doppelt-2.docx");
    expect(secondOutcome.files).toContain("2026-09-20_Doppelt-2_Variablen.xlsx");
    expect(Object.values(checkManifest(firstOutcome.dir)).every(Boolean)).toBe(true);
    // And: both exports rightly show as “aktuell” (current)
    for (const id of [one, two]) {
      const lastExport = store.getExportRecord(id)!;
      const status = compareExport(store, lastExport, getExportSettings(store, id, ALL));
      expect({ staleReasons: status.staleReasons, missingFileNames: status.missingFileNames }).toEqual({
        staleReasons: [],
        missingFileNames: [],
      });
      expect(getMethodsSummary(store, id, lastExport.options).exported).toBe("current");
    }
    // When: the second one is exported again, it stays in its folder
    expect((await exportTo(two, out, ALL)).dir).toBe(secondOutcome.dir);
    // When: the first one moves to another folder, the second one still stays in its own
    await exportTo(one, createExportDir(dir, "anderswo"), ALL);
    expect((await exportTo(two, out, ALL)).dir).toBe(secondOutcome.dir);
  });
});
