/**
 * Part files (`packages/media/src/export-write.ts`): a file appears under its name only complete. A file of its own,
 * because the mock of `node:fs/promises` applies to all tests of a file; it plays a program that holds a file open.
 */
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { getPartFilePath, writeViaPartFile } from "../src/export-write.ts";
import { toFriendlyWriteError } from "../src/write-check.ts";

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

describe("Writing via a part file", () => {
  let dir: string;
  let path: string;
  // Given: a file of the last export
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "feldspur-part-"));
    path = join(dir, "Tag.docx");
    writeFileSync(path, "alt");
    lock.refusalCount = 0;
    lock.code = "EPERM";
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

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
    expect(readdirSync(dir)).toEqual(["Tag.docx"]);
  });

  it("tries again if a virus scanner holds the file for a moment", async () => {
    lock.refusalCount = 2;
    await writeViaPartFile(path, (partPath) => writeFile(partPath, "neu"));
    expect(readFileSync(path, "utf8")).toBe("neu");
  });

  it.each(["EPERM", "EBUSY"])(
    "gives up after three attempts and names the file, not the part file (%s)",
    async (code) => {
      // Given: the file stays open in Word
      lock.refusalCount = 3;
      lock.code = code;
      // When: the new one is written
      const error = await writeViaPartFile(path, (partPath) => writeFile(partPath, "neu")).catch(toFriendlyWriteError);
      // Then: the message says which file to close; the old one is whole, no part file is left
      expect(error).toMatchObject({ code: "media/write-check.fileOpenElsewhere", params: { file: "Tag.docx" } });
      expect(readFileSync(path, "utf8")).toBe("alt");
      expect(readdirSync(dir)).toEqual(["Tag.docx"]);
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
    const writing = writeViaPartFile(path, (partPath) => write(partPath, controller), controller.signal);
    await expect(writing).rejects.toMatchObject({ name });
    expect(readFileSync(path, "utf8")).toBe("alt");
    expect(readdirSync(dir)).toEqual(["Tag.docx"]);
  });
});
