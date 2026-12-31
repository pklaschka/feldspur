/**
 * Copy originals into the session's export folder and check an export folder later (issue #208, overall concept #202).
 *
 * On request the export puts copies of the original files into the subfolder `Originale/`, one folder per device. The
 * file name begins with the source's short label (as in the companion log), so two `C0001.MP4` from different cards do
 * not collide. Each copy is read again after writing and checked against the checksum from collecting; only then it
 * gets its name (`export-write.ts`). On “Erneut ausgeben” (export again) copies are kept that already belonged to the
 * last export and still have the checksum of their original; rewriting them cost half an hour for 40 GB.
 *
 * `verifyFolder` checks an export folder against its `manifest-sha256.txt`: what is missing, what has changed, what has
 * been added. It needs no project and works with any folder Feldspur exported.
 *
 * Context: `exportSession` (`export.ts`) plans and copies, `apps/desktop/src/main/export/runs/session-export.ts` passes the choice
 * through, the check is run by `apps/desktop/src/main/export/export-folder-check-run.ts`.
 */
import { createReadStream, createWriteStream, existsSync } from "node:fs";
import { mkdir, readdir, readFile, rm, stat } from "node:fs/promises";
import { dirname, extname, join, relative, sep } from "node:path";
import { pipeline } from "node:stream/promises";
import { Transform } from "node:stream";
import type { Device, Source } from "@feldspur/core";
import { MANIFEST_NAME } from "../dataset/dataset.ts";
import { computeFileSha256 } from "../import/hash.ts";
import { log, logSize } from "../log.ts";
import { isSameFile } from "./folder/export-protection.ts";
import { writeViaPartFile } from "./export-write.ts";
import { escapeReservedName, getNameStart } from "../safe-name.ts";
import { defineErrors, type ErrorsOf, defineOutsideError, defineStateError } from "@feldspur/core/errors";

/** One copy: which source goes where (path in the session's export folder, with “/”). */
export interface OriginalCopy {
  source: Source;
  path: string;
}

/** What `copyOriginals` did. */
export interface CopyResult {
  /** Paths in the session's export folder, in the order of the sources. */
  files: string[];
  /** Of those, taken over unchanged from the last export. */
  kept: string[];
  /** Sources whose original was missing and that are therefore not in the folder. */
  missing: Source[];
}

export interface CopyOriginalsOptions {
  /** Copies of the last export in the same folder: with the same content they stay. */
  previousFiles?: readonly string[];
  /** Make every copy anew, also one that could stay; one whose original is missing stays all the same. */
  copyAllAnew?: boolean;
  /**
   * The checksum known for a copy in the folder, so that it need not be read again (`readChecksumsInFolder`). Asked when
   * it is the copy's turn: hours may have passed since the export began.
   */
  getKnownChecksum?: (path: string) => string | undefined;
  abortSignal?: AbortSignal;
  onProgress?: (done: number, total: number) => void;
  /**
   * A copy is complete and checked, and gets its name next; what throws here keeps it from that. Called again before
   * each further attempt if another program holds the file in its place.
   */
  onCopyComplete?: (path: string) => void;
  /** A copy lies in the folder, complete and checked. */
  onCopyInFolder?: (path: string) => void;
}

/** Result of “Prüfsummen einer Ausgabe prüfen…” (check folder). */
export interface FolderCheck {
  folder: string;
  /** Number of files in the checksum list. */
  listedFileCount: number;
  /** Of those, unchanged. */
  unchangedFileCount: number;
  /** In the list, but not in the folder. */
  missingFileNames: string[];
  /** In the folder, but with a different checksum. */
  changedFileNames: string[];
  /** In the folder, but not in the list (e.g. added later). Not an error, only a note. */
  unlistedFileNames: string[];
}

const E = defineErrors("media/originals-copy", {
  copyMismatch: defineOutsideError<{ label: string; fileName: string }>(),
  noManifest: defineStateError<{ name: string }>(),
  manifestEmpty: defineStateError<{ name: string }>(),
});
/** Errors from this module; their texts are in `apps/desktop/src/renderer/errors/texts/`. */
export type OriginalsCopyErrors = ErrorsOf<typeof E>;

/** Subfolder of the copies in the session's export folder. */
export const ORIGINALS_FOLDER = "Originale";

/** Longest folder or file name, in characters and in bytes (Linux allows 255, the part file needs a few). */
const MAX_PART_LENGTH = 120;
const MAX_PART_BYTES = 240;

/**
 * Where each source is copied: `Originale/<device>/<short label>_<file name>`; sources without a device go to
 * `Originale/Ohne_Gerät/`. Two devices with similar-sounding names get separate folders (“Kamera”, “Kamera_2”).
 */
export function planOriginals(sources: readonly Source[], devices: readonly Device[]): OriginalCopy[] {
  const folderNameByDeviceId = new Map<string | null, string>();
  const used = new Set<string>();
  const getDeviceFolder = (id: string | null) => {
    if (!folderNameByDeviceId.has(id)) {
      const label = id ? (devices.find((device) => device.id === id)?.label ?? "Gerät") : "Ohne Gerät";
      const base = toSafePathPart(label);
      let name = base;
      for (let suffix = 2; used.has(name.toLowerCase()); suffix++) name = `${base}_${suffix}`;
      used.add(name.toLowerCase());
      folderNameByDeviceId.set(id, name);
    }
    return folderNameByDeviceId.get(id)!;
  };
  return sources.map((source) => ({
    source,
    path: `${ORIGINALS_FOLDER}/${getDeviceFolder(source.deviceId)}/${toSafePathPart(`${source.label}_${source.fileName}`)}`,
  }));
}

/** Total size of the originals in bytes, for the note at the switch and the space check. */
export function countOriginalsBytes(sources: readonly Source[]): number {
  return sources.reduce((byteSum, source) => byteSum + source.sizeBytes, 0);
}

/**
 * Copies the planned originals to `outFolder`, which must exist. Progress in bytes: writing and re-checking each count the size once, so
 * `total` is twice the originals. Cancel via `abortSignal`; a half-written copy is removed.
 */
export async function copyOriginals(
  outFolder: string,
  plan: readonly OriginalCopy[],
  options: CopyOriginalsOptions = {},
): Promise<CopyResult> {
  const { abortSignal, onProgress } = options;
  const previous = new Set(options.previousFiles ?? []);
  const total = plan.reduce((byteSum, copy) => byteSum + 2 * copy.source.sizeBytes, 0);
  let done = 0;
  const result: CopyResult = { files: [], kept: [], missing: [] };
  // Same size is not enough: another recording can have the same name and length, and the checksum list vouches for it.
  const isCopyOf = async (source: Source, path: string, dest: string) => {
    const stats = await stat(dest).catch(() => null);
    if (!stats?.isFile() || stats.size !== source.sizeBytes || !previous.has(path)) return false;
    const onBytes = (bytes: number) => onProgress?.(done + bytes, total);
    return (
      (options.getKnownChecksum?.(path) ?? (await computeFileSha256(dest, { abortSignal, onBytes }))) === source.sha256
    );
  };
  onProgress?.(done, total);
  for (const { source, path } of plan) {
    abortSignal?.throwIfAborted();
    const dest = join(outFolder, ...path.split("/"));
    // The original itself lies at this place (project opened from the session's export folder and the copies linked as
    // originals): it is its own copy.
    const isOriginalItself = existsSync(dest) && isSameFile(source.originalPath, dest);
    // Without its original a copy cannot be made anew. Left out, it would lie in the folder as a file nobody knows,
    // and stop every later export.
    const canStay = !options.copyAllAnew || !existsSync(source.originalPath);
    if (isOriginalItself || (canStay && (await isCopyOf(source, path, dest)))) {
      log("export", `copy stays: ${path}`);
      result.files.push(path);
      result.kept.push(path);
      options.onCopyInFolder?.(path);
    } else if (!existsSync(source.originalPath)) {
      log("export", `original missing, no copy: ${source.label} ${source.originalPath}`);
      result.missing.push(source);
    } else {
      await copyOriginal(source, outFolder, dest, abortSignal, {
        onBytes: (bytes) => onProgress?.(done + bytes, total),
        onComplete: () => options.onCopyComplete?.(path),
      });
      log("export", `copied and checked: ${path} (${logSize(source.sizeBytes)})`);
      result.files.push(path);
      options.onCopyInFolder?.(path);
    }
    done += 2 * source.sizeBytes;
    onProgress?.(done, total);
  }
  return result;
}

/** Remove empty folders under `Originale/`, e.g. after old copies were dropped. */
export async function pruneOriginalsFolder(outFolder: string): Promise<void> {
  const root = join(outFolder, ORIGINALS_FOLDER);
  if (!existsSync(root)) return;
  const walk = async (folder: string): Promise<boolean> => {
    let empty = true;
    for (const entry of await readdir(folder, { withFileTypes: true })) {
      if (entry.isDirectory() && (await walk(join(folder, entry.name))))
        await rm(join(folder, entry.name), { recursive: true });
      else empty = false;
    }
    return empty;
  };
  if (await walk(root)) await rm(root, { recursive: true });
}

/** Lines of the checksum list: `<64 hex>  <path>` (sha256sum format, also with `*` before the path). */
export function parseManifest(text: string): { sha: string; path: string }[] {
  const out: { sha: string; path: string }[] = [];
  for (const line of text.split(/\r?\n/)) {
    const match = /^([0-9a-fA-F]{64}) [ *](.+)$/.exec(line);
    if (match) out.push({ sha: match[1]!.toLowerCase(), path: match[2]! });
  }
  return out;
}

/**
 * The checksums an export folder states about its files (`MANIFEST_NAME`), without checking them.
 *
 * @returns Checksum by path; empty without a list.
 */
export async function readChecksumsInFolder(folder: string): Promise<Map<string, string>> {
  const text = await readFile(join(folder, MANIFEST_NAME), "utf8").catch(() => "");
  return new Map(parseManifest(text).map(({ sha, path }) => [path, sha]));
}

/**
 * Test an export folder against its checksum list. Reads every listed file completely.
 * System files such as `.DS_Store` or `Thumbs.db` do not count as “added”.
 *
 * @param options.onProgress How many of the listed files are through, and how many the list names.
 */
export async function verifyFolder(
  folder: string,
  options: { abortSignal?: AbortSignal; onProgress?: (doneCount: number, totalCount: number) => void } = {},
): Promise<FolderCheck> {
  let text: string;
  try {
    text = await readFile(join(folder, MANIFEST_NAME), "utf8");
  } catch {
    throw E.noManifest({ name: MANIFEST_NAME });
  }
  const entries = parseManifest(text);
  if (!entries.length) throw E.manifestEmpty({ name: MANIFEST_NAME });
  const folderCheck: FolderCheck = {
    folder,
    listedFileCount: entries.length,
    unchangedFileCount: 0,
    missingFileNames: [],
    changedFileNames: [],
    unlistedFileNames: [],
  };
  options.onProgress?.(0, entries.length);
  const filePaths = await findFiles(folder);
  const filePathByComparedPath = new Map(
    filePaths.map((filePath) => [normalizePathForComparing(filePath), filePath] as const),
  );
  for (const [index, entry] of entries.entries()) {
    options.abortSignal?.throwIfAborted();
    // The name as the folder spells it; without one the listed path has to do (a link, or a drive that ignores case).
    const filePath = filePathByComparedPath.get(normalizePathForComparing(entry.path)) ?? entry.path;
    const path = join(folder, ...filePath.split("/"));
    const stats = await stat(path).catch(() => null);
    if (!stats?.isFile()) folderCheck.missingFileNames.push(entry.path);
    else if ((await computeFileSha256(path, { abortSignal: options.abortSignal })) === entry.sha)
      folderCheck.unchangedFileCount++;
    else folderCheck.changedFileNames.push(entry.path);
    options.onProgress?.(index + 1, entries.length);
  }
  const listedPaths = new Set([...entries.map((entry) => normalizePathForComparing(entry.path)), MANIFEST_NAME]);
  folderCheck.unlistedFileNames = filePaths.filter(
    (file) =>
      !listedPaths.has(normalizePathForComparing(file)) && !/(^|\/)(\.DS_Store|Thumbs\.db|desktop\.ini)$/i.test(file),
  );
  log(
    "export",
    `folder checked ${folder}: ${folderCheck.unchangedFileCount} of ${folderCheck.listedFileCount} unchanged, ${folderCheck.missingFileNames.length} missing, ${folderCheck.changedFileNames.length} changed, ${folderCheck.unlistedFileNames.length} added`,
  );
  return folderCheck;
}

/**
 * Folder or file name without characters that bother Windows or macOS; empty becomes “_”. Very long names are shortened
 * in the middle so the extension stays: without it nobody would later know what kind of file it is.
 */
function toSafePathPart(text: string): string {
  const clean = text
    .normalize("NFC")
    // eslint-disable-next-line no-control-regex -- control characters are not allowed in file names
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ")
    .replace(/\s+/g, "_")
    .replace(/^[._]+|[. ]+$/g, "");
  if (getNameStart(clean, MAX_PART_LENGTH, MAX_PART_BYTES) === clean) return escapeReservedName(clean) || "_";
  const extension = extname(clean).length <= 12 ? extname(clean) : "";
  const stem = getNameStart(clean, MAX_PART_LENGTH - extension.length, MAX_PART_BYTES - Buffer.byteLength(extension));
  return escapeReservedName(stem.replace(/[._]+$/, "") + extension);
}

/**
 * Copies one original to `dest` in the session's folder `outFolder`, reads the copy again and checks it against the checksum
 * from collecting.
 */
async function copyOriginal(
  source: Source,
  outFolder: string,
  dest: string,
  abortSignal: AbortSignal | undefined,
  { onBytes, onComplete }: { onBytes: (bytes: number) => void; onComplete: () => void },
): Promise<void> {
  // The folders below the session's are made as needed, but never that one: if it is gone, so are the files before.
  await stat(outFolder);
  await mkdir(dirname(dest), { recursive: true });
  let writtenBytes = 0;
  await writeViaPartFile(
    dest,
    async (partPath) => {
      await pipeline(
        createReadStream(source.originalPath, { highWaterMark: 1 << 20 }),
        new Transform({
          transform(chunk: Buffer, _enc, callback) {
            writtenBytes += chunk.length;
            onBytes(writtenBytes);
            callback(null, chunk);
          },
        }),
        createWriteStream(partPath),
        { signal: abortSignal },
      );
      const checksum = await computeFileSha256(partPath, {
        abortSignal,
        onBytes: (bytes) => onBytes(writtenBytes + bytes),
      });
      if (checksum !== source.sha256) throw E.copyMismatch({ label: source.label, fileName: source.fileName });
    },
    { abortSignal, beforeReplacing: onComplete },
  );
}

/** All files under `folder` as paths with “/”, relative to `folder`. */
async function findFiles(folder: string): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await readdir(folder, { withFileTypes: true, recursive: true })) {
    if (!entry.isFile()) continue;
    out.push(relative(folder, join(entry.parentPath, entry.name)).split(sep).join("/"));
  }
  return out;
}

/**
 * One spelling of a path for comparing: the checksum list writes umlauts composed (NFC), a folder that was zipped on a
 * Mac or lies on some network drives has them decomposed (NFD). To the eye both are the same name.
 */
function normalizePathForComparing(path: string) {
  return path.normalize("NFC");
}
