/**
 * Pre-check of the export folder and understandable error texts when writing
 * (`packages/media/src/write-check.ts`).
 */
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vite-plus/test";
import { ensureWritable, toFriendlyWriteError, toFriendlyWriteErrorIn } from "../src/write-check.ts";

const createErrnoError = (code: string, path?: string) =>
  Object.assign(new Error(`${code}: irgendwas, open '${path}'`), { code, path });

const W = "media/write-check";

describe("friendlyWriteError", () => {
  it.each`
    code        | path               | folder       | expected                        | values
    ${"EBUSY"}  | ${"/x/Tag.docx"}   | ${undefined} | ${`${W}.fileOpenElsewhere`}     | ${{ file: "Tag.docx" }}
    ${"EPERM"}  | ${"C:/x/Tag.docx"} | ${undefined} | ${`${W}.fileOpenElsewhere`}     | ${{ file: "Tag.docx" }}
    ${"EBUSY"}  | ${undefined}       | ${undefined} | ${`${W}.someFileOpenElsewhere`} | ${{}}
    ${"ENOSPC"} | ${"/x/a.mp4"}      | ${undefined} | ${`${W}.diskFull`}              | ${{}}
    ${"EACCES"} | ${"/x/a.mp4"}      | ${undefined} | ${`${W}.noWriteAccess`}         | ${{ dir: "/x" }}
    ${"EACCES"} | ${undefined}       | ${"/ziel"}   | ${`${W}.noWriteAccess`}         | ${{ dir: "/ziel" }}
  `("$code at $path becomes $expected", ({ code, path, folder, expected, values }) => {
    const error = createErrnoError(code, path);
    // Then: the error carries the code, the values for the text and the cause
    expect(toFriendlyWriteError(error, folder)).toMatchObject({
      code: expected,
      kind: "outside",
      params: values,
      cause: error,
    });
  });

  it("leaves other errors unchanged", () => {
    const io = createErrnoError("EIO", "/x");
    expect(toFriendlyWriteError(io)).toBe(io);
    const other = new Error("ffmpeg kaputt");
    expect(toFriendlyWriteError(other)).toBe(other);
  });
});

describe("friendlyWriteErrorIn", () => {
  it.each`
    code        | path                                    | expected
    ${"EBUSY"}  | ${"/ziel/Tag/a.docx"}                   | ${`${W}.fileOpenElsewhere`}
    ${"EACCES"} | ${undefined}                            | ${`${W}.noWriteAccess`}
    ${"ENOSPC"} | ${"/tmp/x.mp4"}                         | ${`${W}.diskFull`}
    ${"EBUSY"}  | ${"/tmp/feldspur-export-1/still-1.jpg"} | ${null}
    ${"EACCES"} | ${"/ziel/Tag2/a.docx"}                  | ${null}
  `("$code at $path, export folder /ziel/Tag: $expected", ({ code, path, expected }) => {
    const error = createErrnoError(code, path);
    const friendly = toFriendlyWriteErrorIn(error, "/ziel/Tag");
    // Errors outside the export folder (expected null) stay unchanged; a full disk applies everywhere.
    if (expected === null) expect(friendly).toBe(error);
    else expect(friendly).toMatchObject({ code: expected });
  });
});

describe("ensureWritable", () => {
  const dir = mkdtempSync(join(tmpdir(), "feldspur-write-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  it("accepts new and writable files", async () => {
    const filePath = join(dir, "da.docx");
    writeFileSync(filePath, "x");
    await expect(ensureWritable([filePath, join(dir, "new.xlsx")])).resolves.toBeUndefined();
  });
  it.skipIf(process.getuid?.() === 0 || process.platform === "win32")("reports a read-only file", async () => {
    const filePath = join(dir, "geschuetzt.docx");
    writeFileSync(filePath, "x");
    chmodSync(filePath, 0o444);
    await expect(ensureWritable([filePath])).rejects.toMatchObject({ code: "media/write-check.noWriteAccess" });
  });
});
