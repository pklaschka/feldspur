/**
 * Reading one file out of an archive on disk (`packages/media/src/zip.ts`): from Feldspur's own archives, from others
 * and from files that are none.
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { createZip, findZipEntry } from "../src/zip.ts";

/**
 * An archive whose directory gives its first file a size no archive of this length can hold: what a broken or hostile
 * file may claim.
 */
function getArchiveWithImpossibleFileSize(entries: { entryName: string; content: Buffer }[]): Buffer {
  const archive = createZip(entries);
  const directoryOffset = archive.readUInt32LE(archive.length - 6);
  // Packed size of the first directory entry (offset 20 in it).
  archive.writeUInt32LE(0x7fffffff, directoryOffset + 20);
  return archive;
}

describe("one file out of an archive", () => {
  const ENTRIES = [
    { entryName: "erste.txt", content: Buffer.from("eins ".repeat(500)) },
    { entryName: "Ordner/Größe.txt", content: Buffer.from("zwei") },
  ];
  let folder: string;
  let path: string;
  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "feldspur-zip-"));
    path = join(folder, "archiv.zip");
  });
  afterEach(() => rmSync(folder, { recursive: true, force: true }));

  it.each(ENTRIES)("reads $entryName", ({ entryName, content }) => {
    writeFileSync(path, createZip(ENTRIES));
    expect(findZipEntry(path, entryName)?.equals(content)).toBe(true);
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
    situation                    | content                                      | entryName
    ${"no such file in it"}      | ${createZip(ENTRIES)}                        | ${"fehlt.txt"}
    ${"an empty file"}           | ${Buffer.alloc(0)}                           | ${"erste.txt"}
    ${"no archive"}              | ${Buffer.from("just text")}                  | ${"erste.txt"}
    ${"an archive cut short"}    | ${createZip(ENTRIES).subarray(0, 60)}        | ${"erste.txt"}
    ${"a directory that is off"} | ${createZip(ENTRIES).subarray(20)}           | ${"erste.txt"}
    ${"a file larger than it"}   | ${getArchiveWithImpossibleFileSize(ENTRIES)} | ${"erste.txt"}
  `("finds nothing: $situation", ({ content, entryName }: { content: Buffer; entryName: string }) => {
    writeFileSync(path, content);
    expect(findZipEntry(path, entryName)).toBeNull();
  });

  it("finds nothing where there is no archive at all", () => {
    expect(findZipEntry(join(folder, "gibt-es-nicht.zip"), "erste.txt")).toBeNull();
  });
});
