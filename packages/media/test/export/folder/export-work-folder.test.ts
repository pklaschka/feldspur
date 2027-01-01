/**
 * The working folder of an export in the temp directory (`packages/media/src/export/folder/export-work-folder.ts`): those of a crashed
 * app are removed, nothing else.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { createWorkFolder, removeOutdatedWorkFolders } from "../../../src/export/folder/export-work-folder.ts";

let tempFolder: string;
beforeEach(() => {
  tempFolder = mkdtempSync(join(tmpdir(), "feldspur-work-folder-"));
  // Windows reads TEMP, the other systems TMPDIR.
  for (const name of ["TMPDIR", "TEMP", "TMP"]) vi.stubEnv(name, tempFolder);
});
afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(tempFolder, { recursive: true, force: true });
});

it("removes only the working folders whose app no longer runs", async () => {
  // Given: the folder of this app, and one of an app that ended, with a still in it
  const ownWorkFolder = await createWorkFolder();
  const endedProcessId = spawnSync(process.execPath, ["--version"]).pid;
  const outdatedWorkFolder = ownWorkFolder.replace(`-${process.pid}-`, `-${endedProcessId}-`);
  // And: what is not from Feldspur, or not a working folder
  const otherFolders = ["feldspur-export-Notizen", `feldspur-export-${endedProcessId}`, "feldspur-export-day-a1b2c3"];
  for (const folder of [outdatedWorkFolder, ...otherFolders.map((name) => join(tempFolder, name))]) mkdirSync(folder);
  writeFileSync(join(outdatedWorkFolder, "still.png"), "Bild");
  // When
  await removeOutdatedWorkFolders();
  // Then
  expect(existsSync(outdatedWorkFolder)).toBe(false);
  expect(existsSync(ownWorkFolder)).toBe(true);
  expect(otherFolders.filter((name) => existsSync(join(tempFolder, name)))).toEqual(otherFolders);
  expect(basename(ownWorkFolder)).toMatch(/^feldspur-export-\d+-/);
});
