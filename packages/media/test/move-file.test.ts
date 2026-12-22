/** Moving a finished file while another program may still hold it (`packages/media/src/move-file.ts`). */
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import * as fsPromises from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { moveFile } from "../src/move-file.ts";

vi.mock("node:fs/promises", { spy: true });

const createFileError = (code: string) => Object.assign(new Error(code), { code });

describe("moveFile", () => {
  let dir: string;
  let fromPath: string;
  let toPath: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "feldspur-move-"));
    fromPath = join(dir, "from.mp4");
    toPath = join(dir, "to.mp4");
    writeFileSync(fromPath, "film");
  });
  afterEach(() => {
    vi.resetAllMocks();
    rmSync(dir, { recursive: true, force: true });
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
    expect(fsPromises.rename).toHaveBeenCalledOnce();
  });

  it("reports any other error at once", async () => {
    await expect(moveFile(join(dir, "missing.mp4"), toPath)).rejects.toMatchObject({ code: "ENOENT" });
    expect(fsPromises.rename).toHaveBeenCalledOnce();
  });
});
