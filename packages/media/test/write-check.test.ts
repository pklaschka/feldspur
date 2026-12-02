/**
 * Vorabprüfung des Ausgabeordners und verständliche Fehlertexte beim Schreiben
 * (`packages/media/src/write-check.ts`).
 */
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vite-plus/test";
import { ensureWritable, friendlyWriteError, friendlyWriteErrorIn } from "../src/write-check.ts";

const errno = (code: string, path?: string) =>
  Object.assign(new Error(`${code}: irgendwas, open '${path}'`), { code, path });

const W = "media/write-check";

describe("friendlyWriteError", () => {
  it.each`
    code        | pfad               | ordner       | kennung                         | werte
    ${"EBUSY"}  | ${"/x/Tag.docx"}   | ${undefined} | ${`${W}.fileOpenElsewhere`}     | ${{ file: "Tag.docx" }}
    ${"EPERM"}  | ${"C:/x/Tag.docx"} | ${undefined} | ${`${W}.fileOpenElsewhere`}     | ${{ file: "Tag.docx" }}
    ${"EBUSY"}  | ${undefined}       | ${undefined} | ${`${W}.someFileOpenElsewhere`} | ${{}}
    ${"ENOSPC"} | ${"/x/a.mp4"}      | ${undefined} | ${`${W}.diskFull`}              | ${{}}
    ${"EACCES"} | ${"/x/a.mp4"}      | ${undefined} | ${`${W}.noWriteAccess`}         | ${{ dir: "/x" }}
    ${"EACCES"} | ${undefined}       | ${"/ziel"}   | ${`${W}.noWriteAccess`}         | ${{ dir: "/ziel" }}
  `("$code bei $pfad wird zu $kennung", ({ code, pfad, ordner, kennung, werte }) => {
    const e = errno(code, pfad);
    // Dann: trägt der Fehler die Kennung, die Werte für den Text und die Ursache
    expect(friendlyWriteError(e, ordner)).toMatchObject({ code: kennung, kind: "outside", params: werte, cause: e });
  });

  it("lässt andere Fehler unverändert", () => {
    const io = errno("EIO", "/x");
    expect(friendlyWriteError(io)).toBe(io);
    const other = new Error("ffmpeg kaputt");
    expect(friendlyWriteError(other)).toBe(other);
  });
});

describe("friendlyWriteErrorIn", () => {
  it.each`
    code        | pfad                                    | kennung
    ${"EBUSY"}  | ${"/ziel/Tag/a.docx"}                   | ${`${W}.fileOpenElsewhere`}
    ${"EACCES"} | ${undefined}                            | ${`${W}.noWriteAccess`}
    ${"ENOSPC"} | ${"/tmp/x.mp4"}                         | ${`${W}.diskFull`}
    ${"EBUSY"}  | ${"/tmp/feldspur-export-1/still-1.jpg"} | ${null}
    ${"EACCES"} | ${"/ziel/Tag2/a.docx"}                  | ${null}
  `("$code bei $pfad, Ausgabeordner /ziel/Tag: $kennung", ({ code, pfad, kennung }) => {
    const e = errno(code, pfad);
    const r = friendlyWriteErrorIn(e, "/ziel/Tag");
    // Fehler außerhalb des Ausgabeordners (kennung null) bleiben unverändert; ein voller Datenträger gilt überall.
    if (kennung === null) expect(r).toBe(e);
    else expect(r).toMatchObject({ code: kennung });
  });
});

describe("ensureWritable", () => {
  const dir = mkdtempSync(join(tmpdir(), "feldspur-write-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  it("akzeptiert neue und beschreibbare Dateien", async () => {
    const f = join(dir, "da.docx");
    writeFileSync(f, "x");
    await expect(ensureWritable([f, join(dir, "neu.xlsx")])).resolves.toBeUndefined();
  });
  it.skipIf(process.getuid?.() === 0 || process.platform === "win32")(
    "meldet eine schreibgeschützte Datei",
    async () => {
      const f = join(dir, "geschuetzt.docx");
      writeFileSync(f, "x");
      chmodSync(f, 0o444);
      await expect(ensureWritable([f])).rejects.toMatchObject({ code: "media/write-check.noWriteAccess" });
    },
  );
});
