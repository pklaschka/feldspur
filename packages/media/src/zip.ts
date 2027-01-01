/**
 * ZIP archives as Office files are: writing a small one (`createZip`, for `xlsx.ts`) and reading a single file out of
 * one without unpacking the rest (`findZipEntry`, for `export-identity.ts`). Without an additional dependency.
 */
import { closeSync, fstatSync, openSync, readSync } from "node:fs";
import { crc32, deflateRawSync, inflateRawSync } from "node:zlib";

/** A file to be written into an archive. */
export interface ZipEntry {
  /** Path in the archive, such as `xl/workbook.xml`. */
  name: string;
  content: Buffer;
}

/** Where a file is stored in an archive, as the archive's directory says. */
interface ZipDirectoryEntry {
  method: number;
  packedBytes: number;
  localHeaderOffset: number;
}

const LOCAL_HEADER_SIGNATURE = 0x04034b50;
const LOCAL_HEADER_BYTES = 30;
const DIRECTORY_ENTRY_SIGNATURE = 0x02014b50;
const DIRECTORY_ENTRY_BYTES = 46;
const DIRECTORY_END_SIGNATURE = 0x06054b50;
const DIRECTORY_END_BYTES = 22;
/** Longest comment a ZIP archive may end with; the end of the directory comes before it. */
const MAX_COMMENT_BYTES = 0xffff;
const METHOD_STORED = 0;
const METHOD_DEFLATED = 8;
/** Largest directory or file `findZipEntry` reads: what Feldspur looks for is tiny, and a broken file may claim more. */
const MAX_READ_BYTES = 4 * 1024 ** 2;

/** ZIP archive (Deflate). The same content yields the same archive byte for byte. */
export function createZip(entries: ZipEntry[]): Buffer {
  const locals: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  // Fixed timestamp 1.1.1980: same table → same file.
  const time = 0;
  const date = (0 << 9) | (1 << 5) | 1;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, "utf8");
    const packed = deflateRawSync(entry.content);
    const crc = crc32(entry.content);
    const local = Buffer.alloc(LOCAL_HEADER_BYTES);
    local.writeUInt32LE(LOCAL_HEADER_SIGNATURE, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // names in UTF-8
    local.writeUInt16LE(METHOD_DEFLATED, 8);
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(entry.content.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    locals.push(local, name, packed);

    const folder = Buffer.alloc(DIRECTORY_ENTRY_BYTES);
    folder.writeUInt32LE(DIRECTORY_ENTRY_SIGNATURE, 0);
    folder.writeUInt16LE(20, 4);
    folder.writeUInt16LE(20, 6);
    folder.writeUInt16LE(0x0800, 8);
    folder.writeUInt16LE(METHOD_DEFLATED, 10);
    folder.writeUInt16LE(time, 12);
    folder.writeUInt16LE(date, 14);
    folder.writeUInt32LE(crc, 16);
    folder.writeUInt32LE(packed.length, 20);
    folder.writeUInt32LE(entry.content.length, 24);
    folder.writeUInt16LE(name.length, 28);
    folder.writeUInt32LE(offset, 42);
    central.push(folder, name);
    offset += local.length + name.length + packed.length;
  }
  const centralDirectorySize = central.reduce((byteSum, entry) => byteSum + entry.length, 0);
  const end = Buffer.alloc(DIRECTORY_END_BYTES);
  end.writeUInt32LE(DIRECTORY_END_SIGNATURE, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralDirectorySize, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, ...central, end]);
}

/**
 * Reads one small file out of a ZIP archive on disk; the rest of the archive is not read, however large it is.
 *
 * @returns null if the archive is missing, not readable or not one, or if there is no such file in it.
 */
export function findZipEntry(archivePath: string, entryName: string): Buffer | null {
  let fileDescriptor: number | null = null;
  try {
    const openFile = openSync(archivePath, "r");
    fileDescriptor = openFile;
    const archiveBytes = fstatSync(openFile).size;
    const read = (offset: number, byteCount: number): Buffer => {
      if (byteCount > MAX_READ_BYTES || offset < 0 || offset + byteCount > archiveBytes)
        throw new RangeError(`not a readable archive: ${byteCount} bytes at ${offset}`);
      const chunk = Buffer.alloc(byteCount);
      return chunk.subarray(0, readSync(openFile, chunk, 0, byteCount, offset));
    };
    const tailBytes = Math.min(archiveBytes, DIRECTORY_END_BYTES + MAX_COMMENT_BYTES);
    const tail = read(archiveBytes - tailBytes, tailBytes);
    const signature = Buffer.alloc(4);
    signature.writeUInt32LE(DIRECTORY_END_SIGNATURE);
    const endOffset = tail.lastIndexOf(signature);
    if (endOffset < 0) return null;
    const directory = read(tail.readUInt32LE(endOffset + 16), tail.readUInt32LE(endOffset + 12));
    const entry = findDirectoryEntry(directory, entryName);
    if (!entry) return null;
    const localHeader = read(entry.localHeaderOffset, LOCAL_HEADER_BYTES);
    const dataOffset =
      entry.localHeaderOffset + LOCAL_HEADER_BYTES + localHeader.readUInt16LE(26) + localHeader.readUInt16LE(28);
    const packed = read(dataOffset, entry.packedBytes);
    if (entry.method === METHOD_STORED) return packed;
    return entry.method === METHOD_DEFLATED ? inflateRawSync(packed, { maxOutputLength: MAX_READ_BYTES }) : null;
  } catch {
    return null;
  } finally {
    if (fileDescriptor !== null) closeSync(fileDescriptor);
  }
}

/** The entry named `entryName` in the directory of an archive; null if there is none. */
function findDirectoryEntry(directory: Buffer, entryName: string): ZipDirectoryEntry | null {
  let offset = 0;
  while (
    offset + DIRECTORY_ENTRY_BYTES <= directory.length &&
    directory.readUInt32LE(offset) === DIRECTORY_ENTRY_SIGNATURE
  ) {
    const nameStart = offset + DIRECTORY_ENTRY_BYTES;
    const nameEnd = nameStart + directory.readUInt16LE(offset + 28);
    if (directory.toString("utf8", nameStart, nameEnd) === entryName)
      return {
        method: directory.readUInt16LE(offset + 10),
        packedBytes: directory.readUInt32LE(offset + 20),
        localHeaderOffset: directory.readUInt32LE(offset + 42),
      };
    offset = nameEnd + directory.readUInt16LE(offset + 30) + directory.readUInt16LE(offset + 32);
  }
  return null;
}
