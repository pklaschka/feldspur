/**
 * Reading one file out of an archive on disk (`packages/media/src/zip.ts`): from Feldspur's own archives, from others
 * and from files that are none.
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { createZip, findZipEntry } from "../src/zip.ts";

describe("one file out of an archive", () => {
  const ENTRIES = [
    { name: "erste.txt", data: Buffer.from("eins ".repeat(500)) },
    { name: "Ordner/Größe.txt", data: Buffer.from("zwei") },
  ];
  let dir: string;
  let path: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "feldspur-zip-"));
    path = join(dir, "archiv.zip");
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it.each(ENTRIES)("reads $name", ({ name, data }) => {
    writeFileSync(path, createZip(ENTRIES));
    expect(findZipEntry(path, name)?.equals(data)).toBe(true);
  });

  it("reads an archive that ends with a comment", () => {
    // Given: a comment, as other programs write one
    const archive = createZip(ENTRIES);
    archive.writeUInt16LE(9, archive.length - 2);
    writeFileSync(path, Buffer.concat([archive, Buffer.from("Kommentar")]));
    // Then
    expect(findZipEntry(path, "Ordner/Größe.txt")?.toString()).toBe("zwei");
  });

  it.each`
    situation                    | content
    ${"no such file in it"}      | ${createZip(ENTRIES)}
    ${"an empty file"}           | ${Buffer.alloc(0)}
    ${"no archive"}              | ${Buffer.from("just text")}
    ${"an archive cut short"}    | ${createZip(ENTRIES).subarray(0, 60)}
    ${"a directory that is off"} | ${createZip(ENTRIES).subarray(20)}
  `("finds nothing: $situation", ({ content }) => {
    writeFileSync(path, content);
    expect(findZipEntry(path, "fehlt.txt")).toBeNull();
    expect(findZipEntry(join(dir, "gibt-es-nicht.zip"), "erste.txt")).toBeNull();
  });
});
