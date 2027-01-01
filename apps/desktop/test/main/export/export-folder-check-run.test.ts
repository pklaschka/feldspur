/**
 * The check of an export folder that runs (`apps/desktop/src/main/export/export-folder-check-run.ts`): announced, askable at
 * any time, cancellable, one at a time.
 */
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vite-plus/test";
import type { BrowserWindow } from "electron";
import { IPC, type ExportFolderCheckRun } from "../../../src/shared/api/index.ts";
import { mockWebContents } from "../../mock-webcontents.ts";

vi.mock("electron", () => ({ app: { getPath: () => "" }, powerSaveBlocker: {} }));
const { cancelExportFolderCheck, checkExportFolder, getCurrentExportFolderCheckRun } =
  await import("../../../src/main/export/export-folder-check-run.ts");
const { setWindow } = await import("../../../src/main/window/main-window.ts");

describe("the check of an export folder", () => {
  let folder: string;
  let checkRuns: (ExportFolderCheckRun | null)[] = [];
  beforeAll(() => {
    folder = mkdtempSync(join(tmpdir(), "feldspur-folder-check-"));
    const lines = ["a.txt", "b.txt"].map((fileName) => {
      writeFileSync(join(folder, fileName), fileName);
      return `${createHash("sha256").update(fileName).digest("hex")}  ${fileName}`;
    });
    writeFileSync(join(folder, "manifest-sha256.txt"), `${lines.join("\n")}\n`);
  });
  afterAll(() => rmSync(folder, { recursive: true, force: true }));

  /** A window that is told of the check. */
  const openWindow = (onCheckRun: (checkRun: ExportFolderCheckRun | null) => void = () => {}) => {
    checkRuns = [];
    const webContents = mockWebContents((channel: string, ...[checkRun]: never[]) => {
      if (channel !== IPC.exportFolderCheckRun) return;
      checkRuns.push(checkRun!);
      onCheckRun(checkRun!);
    });
    setWindow({ isDestroyed: () => false, webContents } as unknown as BrowserWindow);
  };

  it("says how far it is and can be asked for", async () => {
    // Given
    openWindow();
    // When
    const check = checkExportFolder(folder);
    // Then
    expect(getCurrentExportFolderCheckRun()).toEqual({ folder, doneCount: 0, totalCount: 0, isCancelling: false });
    expect(await check).toMatchObject({
      listedFileCount: 2,
      unchangedFileCount: 2,
      missingFileNames: [],
      changedFileNames: [],
    });
    expect(checkRuns.at(-2)).toMatchObject({ doneCount: 2, totalCount: 2 });
    expect(checkRuns.at(-1)).toBeNull();
    expect(getCurrentExportFolderCheckRun()).toBeNull();
  });

  it("admits no second check at the same time", async () => {
    openWindow();
    const check = checkExportFolder(folder);
    await expect(checkExportFolder(folder)).rejects.toThrow("main/export-folder-check-run.exportFolderCheckRunning");
    expect(await check).toMatchObject({ unchangedFileCount: 2 });
  });

  it("ends without a result when cancelled", async () => {
    // Given: cancelled once the first files are to be read
    openWindow((checkRun) => checkRun?.totalCount && cancelExportFolderCheck());
    // When, Then
    expect(await checkExportFolder(folder)).toBeNull();
    expect(checkRuns.at(-2)).toMatchObject({ isCancelling: true });
    expect(getCurrentExportFolderCheckRun()).toBeNull();
  });

  it("is over after an error, too", async () => {
    openWindow();
    await expect(checkExportFolder(join(folder, "fehlt"))).rejects.toThrow("noManifest");
    expect(checkRuns.at(-1)).toBeNull();
    expect(getCurrentExportFolderCheckRun()).toBeNull();
  });
});
