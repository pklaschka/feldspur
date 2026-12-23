/**
 * The check of an output folder that runs (`apps/desktop/src/main/output-folder-check-run.ts`): announced, askable at
 * any time, cancellable, one at a time.
 */
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vite-plus/test";
import type { BrowserWindow } from "electron";
import { IPC, type OutputFolderCheckRun } from "../src/shared/api.ts";
import { fakeWebContents } from "./fake-webcontents.ts";

vi.mock("electron", () => ({ app: { getPath: () => "" }, powerSaveBlocker: {} }));
const { cancelOutputFolderCheck, checkOutputFolder, getCurrentOutputFolderCheckRun } =
  await import("../src/main/output-folder-check-run.ts");
const { setWindow } = await import("../src/main/state.ts");

describe("the check of an output folder", () => {
  let dir: string;
  let checkRuns: (OutputFolderCheckRun | null)[] = [];
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "feldspur-folder-check-"));
    const lines = ["a.txt", "b.txt"].map((fileName) => {
      writeFileSync(join(dir, fileName), fileName);
      return `${createHash("sha256").update(fileName).digest("hex")}  ${fileName}`;
    });
    writeFileSync(join(dir, "manifest-sha256.txt"), `${lines.join("\n")}\n`);
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  /** A window that hears of the check. */
  const openWindow = (onCheckRun: (checkRun: OutputFolderCheckRun | null) => void = () => {}) => {
    checkRuns = [];
    const webContents = fakeWebContents((channel: string, ...[checkRun]: never[]) => {
      if (channel !== IPC.outputFolderCheckRun) return;
      checkRuns.push(checkRun!);
      onCheckRun(checkRun!);
    });
    setWindow({ isDestroyed: () => false, webContents } as unknown as BrowserWindow);
  };

  it("says how far it is and can be asked for", async () => {
    // Given
    openWindow();
    // When
    const check = checkOutputFolder(dir);
    // Then
    expect(getCurrentOutputFolderCheckRun()).toEqual({ dir, doneCount: 0, totalCount: 0, isCancelling: false });
    expect(await check).toMatchObject({ listed: 2, ok: 2, missing: [], changed: [] });
    expect(checkRuns.at(-2)).toMatchObject({ doneCount: 2, totalCount: 2 });
    expect(checkRuns.at(-1)).toBeNull();
    expect(getCurrentOutputFolderCheckRun()).toBeNull();
  });

  it("admits no second check at the same time", async () => {
    openWindow();
    const check = checkOutputFolder(dir);
    await expect(checkOutputFolder(dir)).rejects.toThrow("main/output-folder-check-run.outputFolderCheckRunning");
    expect(await check).toMatchObject({ ok: 2 });
  });

  it("ends without a result when cancelled", async () => {
    // Given: cancelled once the first files are to be read
    openWindow((checkRun) => checkRun?.totalCount && cancelOutputFolderCheck());
    // When, Then
    expect(await checkOutputFolder(dir)).toBeNull();
    expect(checkRuns.at(-2)).toMatchObject({ isCancelling: true });
    expect(getCurrentOutputFolderCheckRun()).toBeNull();
  });

  it("is over after an error, too", async () => {
    openWindow();
    await expect(checkOutputFolder(join(dir, "fehlt"))).rejects.toThrow("noManifest");
    expect(checkRuns.at(-1)).toBeNull();
    expect(getCurrentOutputFolderCheckRun()).toBeNull();
  });
});
