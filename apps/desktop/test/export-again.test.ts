/**
 * “Ausgeben” (export) step, again into the same folder (`apps/desktop/src/main/export.ts`): old files are cleaned up,
 * the checksum list is correct, and two sessions do not get in each other's way. Needs ffmpeg, otherwise skipped.
 */
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { ProjectStore } from "@feldspur/core";
import { applyImport, compareExport, getMethodsSummary, scanPaths } from "@feldspur/media";
import { afterAll, beforeAll, describe, expect, it, vi } from "vite-plus/test";
import { hasFFmpeg, makeSyncVideo } from "../../../packages/media/test/fixtures.ts";
import { fakeWebContents } from "./fake-webcontents.ts";
import { fakePowerSaveBlocker } from "./power-blocker.ts";
import type { ExportChoices } from "../src/main/export-choices.ts";
import { IPC, type ExportProgress } from "../src/shared/api.ts";

const userData = mkdtempSync(join(tmpdir(), "feldspur-userdata-"));
vi.mock("electron", () => ({
  app: { getPath: () => userData },
  ipcMain: { on: () => {}, handle: () => {} },
  powerSaveBlocker: fakePowerSaveBlocker(),
}));
const { cancelExport, runExport } = await import("../src/main/export.ts");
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
  const wc = fakeWebContents();
  const ALL: ExportChoices = { video: false, readme: true, changeLog: true, manifest: true };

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
  const exportTo = async (id: string, out: string, options: ExportChoices) => {
    const result = await runExport(store, wc, id, out, options);
    if (!("dir" in result)) throw new Error(`no export: ${JSON.stringify(result)}`);
    return result;
  };

  it.each`
    deselected                             | gone
    ${{ manifest: false }}                 | ${["manifest-sha256.txt"]}
    ${{ readme: false, changeLog: false }} | ${["LIESMICH.html", "Feldtag_2026-09-14_Weniger_Aenderungsprotokoll.csv"]}
  `(
    "cleans up files of the last export that are not produced this time: $gone (#227)",
    async ({ deselected, gone }) => {
      // Given: a session, exported with all records, and a foreign file in the same folder
      const id = await createSession("Weniger");
      const out = join(dir, `weniger-${gone.length}`);
      const first = await exportTo(id, out, ALL);
      for (const fileName of gone) expect(first.files.map((filePath) => basename(filePath))).toContain(fileName);
      writeFileSync(join(first.dir, "eigene-notiz.txt"), "stays");
      // When: exported again into the same folder without these parts
      const again = await exportTo(id, out, { ...ALL, ...deselected });
      // Then: exactly the new files are in the folder, plus the foreign file
      expect(again.dir).toBe(first.dir);
      expect(readdirSync(again.dir).sort()).toEqual(
        [...again.files.map((filePath) => basename(filePath)), "eigene-notiz.txt"].sort(),
      );
      for (const fileName of gone) expect(readdirSync(again.dir)).not.toContain(fileName);
      // And: the checksum list (where there is one) is correct for every file
      if (again.files.some((filePath) => filePath.endsWith("manifest-sha256.txt")))
        expect(Object.values(checkManifest(again.dir)).every(Boolean)).toBe(true);
    },
  );

  it("also cleans up after a cancelled export (#227)", async () => {
    // Given: an export with all records; the next one into the same folder is cancelled during the video
    const id = await createSession("Abbruch");
    const out = join(dir, "abbruch");
    const first = await exportTo(id, out, ALL);
    const stop = fakeWebContents((channel: string, progress: ExportProgress) => {
      if (channel === IPC.exportProgress && progress.step === "montageVideo") cancelExport(id);
    });
    expect(await runExport(store, stop, id, out, { ...ALL, video: true })).toMatchObject({ cancelled: true });
    expect(store.getExportRecord(id)).toBeNull();
    // When: afterwards exported without LIESMICH and checksum list
    const again = await exportTo(id, out, { ...ALL, readme: false, manifest: false });
    // Then: LIESMICH and checksum list of the first export are no longer in the folder
    expect(again.dir).toBe(first.dir);
    expect(readdirSync(again.dir).sort()).toEqual(again.files.map((filePath) => basename(filePath)).sort());
  });

  it("exports two sessions with the same date and title into separate folders (#230)", async () => {
    // Given: two sessions “Doppelt” on the same day; the second one writes “Doppelt?”, which becomes the same in the
    // file name
    const one = await createSession("Doppelt", "2026-09-20");
    const two = await createSession("Doppelt?", "2026-09-20");
    const out = join(dir, "doppelt");
    // When: both are exported into the same folder
    const firstOutcome = await exportTo(one, out, ALL);
    const secondOutcome = await exportTo(two, out, ALL);
    // Then: each lies in its own folder, and neither has overwritten the other's files
    expect(basename(firstOutcome.dir)).toBe("Feldtag_2026-09-20_Doppelt");
    expect(basename(secondOutcome.dir)).toBe("Feldtag_2026-09-20_Doppelt (2)");
    expect(Object.values(checkManifest(firstOutcome.dir)).every(Boolean)).toBe(true);
    // And: both exports rightly show as “aktuell” (current)
    for (const id of [one, two]) {
      const lastExport = store.getExportRecord(id)!;
      const status = compareExport(store, lastExport, getExportSettings(store, id, ALL));
      expect({ changeReasons: status.changeReasons, missingFileNames: status.missingFileNames }).toEqual({
        changeReasons: [],
        missingFileNames: [],
      });
      expect(getMethodsSummary(store, id, lastExport.options).exported).toBe("current");
    }
    // When: the second one is exported again, it stays in its folder
    expect((await exportTo(two, out, ALL)).dir).toBe(secondOutcome.dir);
    // When: the first one moves to another folder, the second one still stays in its own
    await exportTo(one, join(dir, "anderswo"), ALL);
    expect((await exportTo(two, out, ALL)).dir).toBe(secondOutcome.dir);
  });
});
