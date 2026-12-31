/**
 * Part files (`packages/media/src/export/writing/export-write.ts`): a file appears under its name only complete. A file of its own,
 * because the mock of `node:fs/promises` applies to all tests of a file; it plays a program that holds a file open.
 */
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { getPartFilePath, writeViaPartFile } from "../../src/export/writing/export-write.ts";
import { toFriendlyWriteError } from "../../src/export/writing/write-check.ts";

const { lock } = vi.hoisted(() => ({ lock: { refusalCount: 0, code: "EPERM" } }));
vi.mock("node:fs/promises", async (importOriginal) => {
  const original = await importOriginal<typeof import("node:fs/promises")>();
  return {
    ...original,
    rename: vi.fn(async (from: string, to: string) => {
      if (lock.refusalCount-- > 0)
        throw Object.assign(new Error(`${lock.code}: rename '${from}'`), { code: lock.code, path: from, dest: to });
      return original.rename(from, to);
    }),
  };
});

vi.mock("node:timers/promises", () => ({ setTimeout: vi.fn(async () => {}) }));

describe("Writing via a part file", () => {
  let folder: string;
  let path: string;
  // Given: a file of the last export
  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "feldspur-part-"));
    path = join(folder, "Tag.docx");
    writeFileSync(path, "alt");
    lock.refusalCount = 0;
    lock.code = "EPERM";
  });
  afterEach(() => rmSync(folder, { recursive: true, force: true }));

  it.each`
    path                | partPath
    ${"/a.b/Tag.mp4"}   | ${"/a.b/Tag.feldspur-teil.mp4"}
    ${"/ziel/manifest"} | ${"/ziel/manifest.feldspur-teil"}
    ${"/ziel/x.tar.gz"} | ${"/ziel/x.tar.feldspur-teil.gz"}
  `("keeps the extension in the name, so that ffmpeg knows the format: $path", ({ path: finalPath, partPath }) => {
    expect(getPartFilePath(finalPath)).toBe(partPath);
  });

  it("replaces the old file only once the new one is complete", async () => {
    await writeViaPartFile(path, async (partPath) => {
      await writeFile(partPath, "neu");
      expect(readFileSync(path, "utf8")).toBe("alt");
    });
    expect(readFileSync(path, "utf8")).toBe("neu");
    expect(readdirSync(folder)).toEqual(["Tag.docx"]);
  });

  it("tries again for seconds if a virus scanner holds the file: what is written took hours", async () => {
    lock.refusalCount = 9;
    await writeViaPartFile(path, (partPath) => writeFile(partPath, "neu"));
    expect(readFileSync(path, "utf8")).toBe("neu");
    expect(wait).toHaveBeenCalledTimes(9);
    expect(wait).toHaveBeenCalledWith(500, undefined, expect.anything());
  });

  it("asks before every attempt, and leaves a file that was saved while another program held it", async () => {
    // Given: the file is open in Word; the person saves it there after the first attempt
    lock.refusalCount = 1;
    const beforeReplacing = vi.fn(() => {
      if (readFileSync(path, "utf8") !== "alt") throw new TypeError("changed");
      writeFileSync(path, "Notizen");
    });
    // When
    const writing = writeViaPartFile(path, (partPath) => writeFile(partPath, "neu"), { beforeReplacing });
    // Then
    await expect(writing).rejects.toThrow("changed");
    expect(beforeReplacing).toHaveBeenCalledTimes(2);
    expect(readFileSync(path, "utf8")).toBe("Notizen");
    expect(readdirSync(folder)).toEqual(["Tag.docx"]);
  });

  it.each(["EPERM", "EBUSY"])(
    "gives up after ten attempts and names the file, not the part file (%s)",
    async (code) => {
      // Given: the file stays open in Word
      lock.refusalCount = 10;
      lock.code = code;
      // When: the new one is written
      const error = await writeViaPartFile(path, (partPath) => writeFile(partPath, "neu")).catch(toFriendlyWriteError);
      // Then: the message says which file to close; the old one is whole, no part file is left
      expect(error).toMatchObject({ code: "media/write-check.fileOpenElsewhere", params: { file: "Tag.docx" } });
      expect(readFileSync(path, "utf8")).toBe("alt");
      expect(readdirSync(folder)).toEqual(["Tag.docx"]);
    },
  );

  it.each<{ end: string; write: (partPath: string, controller: AbortController) => Promise<void>; name: string }>([
    {
      end: "an error halfway",
      write: async (partPath) => {
        await writeFile(partPath, "ne");
        throw new TypeError("kaputt");
      },
      name: "TypeError",
    },
    {
      end: "a cancellation at the last moment",
      write: async (partPath, controller) => {
        await writeFile(partPath, "neu");
        controller.abort();
      },
      name: "AbortError",
    },
  ])("leaves the old file and no part file after $end", async ({ write, name }) => {
    const controller = new AbortController();
    const writing = writeViaPartFile(path, (partPath) => write(partPath, controller), {
      abortSignal: controller.signal,
    });
    await expect(writing).rejects.toMatchObject({ name });
    expect(readFileSync(path, "utf8")).toBe("alt");
    expect(readdirSync(folder)).toEqual(["Tag.docx"]);
  });

  it.each`
    code        | whatIsWrong                            | expectedError
    ${"EROFS"}  | ${"the drive can only be read"}        | ${{ code: "media/write-check.noWriteAccess" }}
    ${"EACCES"} | ${"the folder must not be changed"}    | ${{ code: "media/write-check.noWriteAccess" }}
    ${"EISDIR"} | ${"a folder has the name of the file"} | ${{ code: "media/write-check.isFolder", params: { file: "Tag.docx" } }}
  `("names it if $whatIsWrong ($code)", ({ code, expectedError }) => {
    const systemError = Object.assign(new Error(code), { code, path });
    expect(toFriendlyWriteError(systemError)).toMatchObject(expectedError);
  });
});
