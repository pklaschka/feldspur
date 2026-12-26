/** Moving a finished file while another program may still hold it (`packages/media/src/move-file.ts`). */
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import * as fsPromises from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { moveFile } from "../src/move-file.ts";

vi.mock("node:fs/promises", { spy: true });

describe("moveFile", () => {
  let folder: string;
  let fromPath: string;
  let toPath: string;
  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "feldspur-move-"));
    fromPath = join(folder, "from.mp4");
    toPath = join(folder, "to.mp4");
    writeFileSync(fromPath, "film");
  });
  afterEach(() => {
    vi.resetAllMocks();
    rmSync(folder, { recursive: true, force: true });
  });

  it("tries again while another program holds the file", async () => {
    // Given: a file that can be neither renamed nor copied at first
    vi.mocked(fsPromises.rename).mockRejectedValueOnce(createFileError("EBUSY"));
    vi.mocked(fsPromises.copyFile).mockRejectedValueOnce(createFileError("EBUSY"));
    // When: it is moved
    await moveFile(fromPath, toPath);
    // Then: it stands at its new place
    expect(readFileSync(toPath, "utf8")).toBe("film");
    expect(existsSync(fromPath)).toBe(false);
  });

  it("copies the file where it cannot be renamed", async () => {
    vi.mocked(fsPromises.rename).mockRejectedValueOnce(createFileError("EXDEV"));
    await moveFile(fromPath, toPath);
    expect(readFileSync(toPath, "utf8")).toBe("film");
    expect(fsPromises.copyFile).toHaveBeenCalledOnce();
    expect(readdirSync(folder).toSorted()).toEqual(["from.mp4", "to.mp4"]);
  });

  it("leaves no half file at the new place if copying ends early: the cache would take it for a finished one", async () => {
    // Given: another drive, which is full after half the file
    vi.mocked(fsPromises.rename).mockRejectedValueOnce(createFileError("EXDEV"));
    vi.mocked(fsPromises.copyFile).mockImplementationOnce(async (_fromPath, copyPath) => {
      writeFileSync(copyPath as string, "fi");
      throw createFileError("ENOSPC");
    });
    // When: it is moved, then the error is reported and nothing lies there
    await expect(moveFile(fromPath, toPath)).rejects.toMatchObject({ code: "ENOSPC" });
    expect(readdirSync(folder)).toEqual(["from.mp4"]);
  });

  it("reports any other error at once", async () => {
    await expect(moveFile(join(folder, "missing.mp4"), toPath)).rejects.toMatchObject({ code: "ENOENT" });
    expect(fsPromises.rename).toHaveBeenCalledOnce();
  });
});

function createFileError(code: string) {
  return Object.assign(new Error(code), { code });
}
