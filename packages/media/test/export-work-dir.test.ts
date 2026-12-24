/**
 * The working folder of an export in the temp directory (`packages/media/src/export-work-dir.ts`): those of a crashed
 * app are removed, nothing else.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { createWorkDir, removeOutdatedWorkDirs } from "../src/export-work-dir.ts";

let tempDir: string;
beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), "feldspur-work-dir-"));
  // Windows reads TEMP, the other systems TMPDIR.
  for (const name of ["TMPDIR", "TEMP", "TMP"]) vi.stubEnv(name, tempDir);
});
afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(tempDir, { recursive: true, force: true });
});

it("removes only the working folders whose app no longer runs", async () => {
  // Given: the folder of this app, and one of an app that ended, with a still in it
  const ownWorkDir = await createWorkDir();
  const endedProcessId = spawnSync(process.execPath, ["--version"]).pid;
  const outdatedWorkDir = ownWorkDir.replace(`-${process.pid}-`, `-${endedProcessId}-`);
  // And: what is not from Feldspur, or not a working folder
  const otherDirs = ["feldspur-export-Notizen", `feldspur-export-${endedProcessId}`, "feldspur-export-day-a1b2c3"];
  for (const dir of [outdatedWorkDir, ...otherDirs.map((name) => join(tempDir, name))]) mkdirSync(dir);
  writeFileSync(join(outdatedWorkDir, "still.png"), "Bild");
  // When
  await removeOutdatedWorkDirs();
  // Then
  expect(existsSync(outdatedWorkDir)).toBe(false);
  expect(existsSync(ownWorkDir)).toBe(true);
  expect(otherDirs.filter((name) => existsSync(join(tempDir, name)))).toEqual(otherDirs);
  expect(basename(ownWorkDir)).toMatch(/^feldspur-export-\d+-/);
});
