/**
 * Pre-check of the session's export folder and understandable error texts when writing
 * (`packages/media/src/export/writing/write-check.ts`).
 */
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it, onTestFinished } from "vite-plus/test";
import { ensureWritable, toFriendlyWriteError, toFriendlyWriteErrorIn } from "../../src/export/writing/write-check.ts";

const KEY_PREFIX = "media/write-check";

describe("friendlyWriteError", () => {
  it.each`
    code        | path               | folder       | expected                                 | values
    ${"EBUSY"}  | ${"/x/Tag.docx"}   | ${undefined} | ${`${KEY_PREFIX}.fileOpenElsewhere`}     | ${{ file: "Tag.docx" }}
    ${"EPERM"}  | ${"C:/x/Tag.docx"} | ${undefined} | ${`${KEY_PREFIX}.fileOpenElsewhere`}     | ${{ file: "Tag.docx" }}
    ${"EBUSY"}  | ${undefined}       | ${undefined} | ${`${KEY_PREFIX}.someFileOpenElsewhere`} | ${{}}
    ${"ENOSPC"} | ${"/x/a.mp4"}      | ${undefined} | ${`${KEY_PREFIX}.diskFull`}              | ${{}}
    ${"EACCES"} | ${"/x/a.mp4"}      | ${undefined} | ${`${KEY_PREFIX}.noWriteAccess`}         | ${{ folder: "/x" }}
    ${"EACCES"} | ${undefined}       | ${"/ziel"}   | ${`${KEY_PREFIX}.noWriteAccess`}         | ${{ folder: "/ziel" }}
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

  it.each`
    code        | syscall     | mode     | expected                              | circumstance
    ${"EACCES"} | ${"open"}   | ${0o644} | ${`${KEY_PREFIX}.fileWriteProtected`} | ${"a file that is there could not be opened for writing"}
    ${"EPERM"}  | ${"open"}   | ${0o444} | ${`${KEY_PREFIX}.fileWriteProtected`} | ${"Windows refuses a file marked read-only"}
    ${"EPERM"}  | ${"open"}   | ${0o644} | ${`${KEY_PREFIX}.fileOpenElsewhere`}  | ${"a writable file is held by another program"}
    ${"EACCES"} | ${"rename"} | ${0o644} | ${`${KEY_PREFIX}.noWriteAccess`}      | ${"nothing may be replaced in the folder"}
    ${"EROFS"}  | ${"open"}   | ${0o644} | ${`${KEY_PREFIX}.noWriteAccess`}      | ${"the whole drive can only be read"}
  `("$code on $syscall becomes $expected when $circumstance", ({ code, syscall, mode, expected }) => {
    // Given: a file of an earlier export
    const folder = mkdtempSync(join(tmpdir(), "feldspur-write-protected-"));
    onTestFinished(() => rmSync(folder, { recursive: true, force: true }));
    const path = join(folder, "Tag.docx");
    writeFileSync(path, "");
    chmodSync(path, mode);
    // When
    const friendly = toFriendlyWriteError(Object.assign(new Error(code), { code, syscall, path }));
    // Then: only the write-protected file is named as such
    expect(friendly).toMatchObject({ code: expected });
    if (expected.endsWith("fileWriteProtected")) expect(friendly).toMatchObject({ params: { file: "Tag.docx" } });
  });

  it("names the file a part file would become, if that is what is write-protected", () => {
    const folder = mkdtempSync(join(tmpdir(), "feldspur-write-protected-"));
    onTestFinished(() => rmSync(folder, { recursive: true, force: true }));
    const partPath = join(folder, "Tag.feldspur-teil.docx");
    writeFileSync(partPath, "");
    const error = Object.assign(new Error("EACCES"), { code: "EACCES", syscall: "open", path: partPath });
    expect(toFriendlyWriteError(error)).toMatchObject({ params: { file: "Tag.docx" } });
  });

  it("leaves other errors unchanged", () => {
    const ioError = createErrnoError("EIO", "/x");
    expect(toFriendlyWriteError(ioError)).toBe(ioError);
    const other = new Error("ffmpeg kaputt");
    expect(toFriendlyWriteError(other)).toBe(other);
  });
});

describe("friendlyWriteErrorIn", () => {
  it.each`
    code        | path                                    | expected
    ${"EBUSY"}  | ${"/ziel/Tag/a.docx"}                   | ${`${KEY_PREFIX}.fileOpenElsewhere`}
    ${"EACCES"} | ${undefined}                            | ${`${KEY_PREFIX}.noWriteAccess`}
    ${"ENOSPC"} | ${"/tmp/x.mp4"}                         | ${`${KEY_PREFIX}.diskFull`}
    ${"EBUSY"}  | ${"/tmp/feldspur-export-1/still-1.jpg"} | ${null}
    ${"EACCES"} | ${"/ziel/Tag2/a.docx"}                  | ${null}
  `("$code at $path, export folder /ziel/Tag: $expected", ({ code, path, expected }) => {
    const error = createErrnoError(code, path);
    const friendly = toFriendlyWriteErrorIn(error, "/ziel/Tag");
    // Errors outside the session's export folder (expected null) stay unchanged; a full disk applies everywhere.
    if (expected === null) expect(friendly).toBe(error);
    else expect(friendly).toMatchObject({ code: expected });
  });
});

describe("ensureWritable", () => {
  const folder = mkdtempSync(join(tmpdir(), "feldspur-write-"));
  afterAll(() => rmSync(folder, { recursive: true, force: true }));
  it("accepts new and writable files", async () => {
    const filePath = join(folder, "da.docx");
    writeFileSync(filePath, "x");
    await expect(ensureWritable([filePath, join(folder, "new.xlsx")])).resolves.toBeUndefined();
  });
  it.skipIf(process.getuid?.() === 0 || process.platform === "win32")("reports a read-only file", async () => {
    const filePath = join(folder, "geschuetzt.docx");
    writeFileSync(filePath, "x");
    chmodSync(filePath, 0o444);
    await expect(ensureWritable([filePath])).rejects.toMatchObject({
      code: "media/write-check.fileWriteProtected",
      params: { file: "geschuetzt.docx" },
    });
  });
});

function createErrnoError(code: string, path?: string) {
  return Object.assign(new Error(`${code}: irgendwas, open '${path}'`), { code, path });
}
