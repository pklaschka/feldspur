/**
 * Copy originals into the export folder and check an export folder later (issue #208, overall concept #202).
 *
 * On request the export puts copies of the original files into the subfolder `Originale/`, one folder per device. The
 * file name begins with the source's short label (as in the companion log), so two `C0001.MP4` from different cards do
 * not collide. Each copy is read again after writing and checked against the checksum from collecting. On “Erneut
 * ausgeben” (export again) copies stay that already belonged to the last export and have the same size; rewriting them
 * cost half an hour for 40 GB. Whether they are still correct is shown by “Ordner prüfen…” (check folder).
 *
 * `verifyFolder` checks an export folder against its `manifest-sha256.txt`: what is missing, what has changed, what has
 * been added. It needs no project and works with any folder Feldspur exported.
 *
 * Context: `exportSession` (`export.ts`) plans and copies, `apps/desktop/src/main/export.ts` passes the choice through,
 * the check is started by `apps/desktop/src/main/ipc/export.ts`.
 */
import { createReadStream, createWriteStream, existsSync } from "node:fs";
import { mkdir, readdir, readFile, rm, stat, statfs } from "node:fs/promises";
import { dirname, extname, join, relative, resolve, sep } from "node:path";
import { pipeline } from "node:stream/promises";
import { Transform } from "node:stream";
import type { Device, Source } from "@feldspur/core";
import { MANIFEST_NAME } from "./dataset.ts";
import { computeFileSha256 } from "./hash.ts";
import { log, logSize } from "./log.ts";
import { defineErrors, type ErrorsOf, outside, state } from "@feldspur/core/errors";

const E = defineErrors("media/originals-copy", {
  notEnoughSpace: outside<{ needed: string; free: string }>(),
  copyMismatch: outside<{ label: string; fileName: string }>(),
  noManifest: state<{ name: string }>(),
  manifestEmpty: state<{ name: string }>(),
});
/** Errors from this module; their texts are in `apps/desktop/src/renderer/errors/texts/`. */
export type OriginalsCopyErrors = ErrorsOf<typeof E>;

/** Subfolder of the copies in the export folder. */
export const ORIGINALS_DIR = "Originale";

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
  if (clean.length <= 120) return clean || "_";
  const extension = extname(clean).length <= 12 ? extname(clean) : "";
  return clean.slice(0, 120 - extension.length).replace(/[._]+$/, "") + extension;
}

/** One copy: which source goes where (path in the export folder, with “/”). */
export interface OriginalCopy {
  source: Source;
  path: string;
}

/**
 * Where each source is copied: `Originale/<device>/<short label>_<file name>`; sources without a device go to
 * `Originale/Ohne_Gerät/`. Two devices with similar-sounding names get separate folders (“Kamera”, “Kamera_2”).
 */
export function planOriginals(sources: readonly Source[], devices: readonly Device[]): OriginalCopy[] {
  const folder = new Map<string | null, string>();
  const used = new Set<string>();
  const getDeviceFolder = (id: string | null) => {
    if (!folder.has(id)) {
      const label = id ? (devices.find((device) => device.id === id)?.label ?? "Gerät") : "Ohne Gerät";
      const base = toSafePathPart(label);
      let name = base;
      for (let suffix = 2; used.has(name.toLowerCase()); suffix++) name = `${base}_${suffix}`;
      used.add(name.toLowerCase());
      folder.set(id, name);
    }
    return folder.get(id)!;
  };
  return sources.map((source) => ({
    source,
    path: `${ORIGINALS_DIR}/${getDeviceFolder(source.deviceId)}/${toSafePathPart(`${source.label}_${source.fileName}`)}`,
  }));
}

/** Total size of the originals in bytes, for the note at the switch and the space check. */
export function countOriginalsBytes(sources: readonly Source[]): number {
  return sources.reduce((byteSum, source) => byteSum + source.sizeBytes, 0);
}

const BYTES_PER_GB = 1024 ** 3;
const formatSize = (bytes: number) =>
  bytes >= BYTES_PER_GB
    ? `${(bytes / BYTES_PER_GB).toFixed(1).replace(".", ",")} GB`
    : `${Math.ceil(bytes / 1024 ** 2)} MB`;

/**
 * Is there enough space for `bytes` in folder `dir` (or the nearest existing folder above)? Leaves 1 % and at least 200
 * MB of room for the export's other files. Otherwise throws `media/originals-copy.notEnoughSpace`: the export aborts
 * before writing anything.
 */
export async function ensureSpace(dir: string, bytes: number): Promise<void> {
  let probe = dir;
  while (!existsSync(probe) && dirname(probe) !== probe) probe = dirname(probe);
  const fs = await statfs(probe);
  const free = fs.bavail * fs.bsize;
  const need = bytes + Math.max(200 * 1024 ** 2, bytes / 100);
  log("export", `space for originals: needs ${logSize(need)}, free ${logSize(free)}`);
  if (need > free) throw E.notEnoughSpace({ needed: formatSize(bytes), free: formatSize(free) });
}

/** What `copyOriginals` did. */
export interface CopyResult {
  /** Paths in the export folder, in the order of the sources. */
  files: string[];
  /** Of those, taken over unchanged from the last export. */
  kept: string[];
  /** Sources whose original was missing and that are therefore not in the folder. */
  missing: Source[];
}

/**
 * Copies the planned originals to `outDir`. Progress in bytes: writing and re-checking each count the size once, so
 * `total` is twice the originals. Cancel via `signal`; a half-written copy is removed.
 */
export async function copyOriginals(
  outDir: string,
  plan: readonly OriginalCopy[],
  options: {
    /** Copies of the last export in the same folder: with the same size they stay. */
    previousFiles?: readonly string[];
    signal?: AbortSignal;
    onProgress?: (done: number, total: number) => void;
  } = {},
): Promise<CopyResult> {
  const previous = new Set(options.previousFiles ?? []);
  const total = plan.reduce((byteSum, copy) => byteSum + 2 * copy.source.sizeBytes, 0);
  let done = 0;
  const report = () => options.onProgress?.(done, total);
  const result: CopyResult = { files: [], kept: [], missing: [] };
  report();
  for (const { source, path } of plan) {
    options.signal?.throwIfAborted();
    const dest = join(outDir, ...path.split("/"));
    if (!existsSync(source.originalPath)) {
      log("export", `original missing, no copy: ${source.label} ${source.originalPath}`);
      result.missing.push(source);
      done += 2 * source.sizeBytes;
      report();
      continue;
    }
    const there = await stat(dest).catch(() => null);
    // The original itself lies at this place (project opened from the export folder and the copies linked as
    // originals): never copy onto itself, writing would empty the file before it is read.
    const itself = resolve(source.originalPath) === resolve(dest);
    if (itself || (there?.isFile() && there.size === source.sizeBytes && previous.has(path))) {
      log("export", `copy stays: ${path}`);
      result.files.push(path);
      result.kept.push(path);
      done += 2 * source.sizeBytes;
      report();
      continue;
    }
    await mkdir(dirname(dest), { recursive: true });
    const before = done;
    try {
      // Write with progress, then read the copy again and check it against the checksum from collecting.
      await pipeline(
        createReadStream(source.originalPath, { highWaterMark: 1 << 20 }),
        new Transform({
          transform(chunk: Buffer, _enc, callback) {
            done += chunk.length;
            report();
            callback(null, chunk);
          },
        }),
        createWriteStream(dest),
        { signal: options.signal },
      );
      const written = done;
      const checksum = await computeFileSha256(dest, {
        signal: options.signal,
        onBytes: (bytes) => {
          done = written + bytes;
          report();
        },
      });
      if (checksum !== source.sha256) throw E.copyMismatch({ label: source.label, fileName: source.fileName });
    } catch (error) {
      await rm(dest, { force: true }).catch(() => {});
      throw error;
    }
    done = before + 2 * source.sizeBytes;
    report();
    log("export", `copied and checked: ${path} (${logSize(source.sizeBytes)})`);
    result.files.push(path);
  }
  return result;
}

/** Remove empty folders under `Originale/`, e.g. after old copies were dropped. */
export async function pruneOriginalsDir(outDir: string): Promise<void> {
  const root = join(outDir, ORIGINALS_DIR);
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

/** Result of “Ordner prüfen…” (check folder). */
export interface FolderCheck {
  dir: string;
  /** Number of files in the checksum list. */
  listed: number;
  /** Of those, unchanged. */
  ok: number;
  /** In the list, but not in the folder. */
  missing: string[];
  /** In the folder, but with a different checksum. */
  changed: string[];
  /** In the folder, but not in the list (e.g. added later). Not an error, only a note. */
  extra: string[];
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

/** All files under `dir` as paths with “/”, relative to `dir`. */
async function findFiles(dir: string): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true, recursive: true })) {
    if (!entry.isFile()) continue;
    out.push(relative(dir, join(entry.parentPath, entry.name)).split(sep).join("/"));
  }
  return out;
}

/**
 * Test an export folder against its checksum list. Reads every listed file completely; progress in bytes.
 * System files such as `.DS_Store` or `Thumbs.db` do not count as “added”.
 */
export async function verifyFolder(
  dir: string,
  options: { signal?: AbortSignal; onProgress?: (done: number, total: number) => void } = {},
): Promise<FolderCheck> {
  let text: string;
  try {
    text = await readFile(join(dir, MANIFEST_NAME), "utf8");
  } catch {
    throw E.noManifest({ name: MANIFEST_NAME });
  }
  const entries = parseManifest(text);
  if (!entries.length) throw E.manifestEmpty({ name: MANIFEST_NAME });
  const result: FolderCheck = { dir, listed: entries.length, ok: 0, missing: [], changed: [], extra: [] };
  const sizes = new Map<string, number>();
  for (const entry of entries) {
    const stats = await stat(join(dir, ...entry.path.split("/"))).catch(() => null);
    if (stats?.isFile()) sizes.set(entry.path, stats.size);
  }
  const total = [...sizes.values()].reduce((byteSum, size) => byteSum + size, 0);
  let done = 0;
  options.onProgress?.(0, total);
  for (const entry of entries) {
    options.signal?.throwIfAborted();
    if (!sizes.has(entry.path)) {
      result.missing.push(entry.path);
      continue;
    }
    const before = done;
    const checksum = await computeFileSha256(join(dir, ...entry.path.split("/")), {
      signal: options.signal,
      onBytes: (bytesCopied) => options.onProgress?.(before + bytesCopied, total),
    });
    done = before + sizes.get(entry.path)!;
    if (checksum === entry.sha) result.ok++;
    else result.changed.push(entry.path);
  }
  const listed = new Set([...entries.map((entry) => entry.path), MANIFEST_NAME]);
  result.extra = (await findFiles(dir)).filter(
    (file) => !listed.has(file) && !/(^|\/)(\.DS_Store|Thumbs\.db|desktop\.ini)$/i.test(file),
  );
  log(
    "export",
    `folder checked ${dir}: ${result.ok} of ${result.listed} unchanged, ${result.missing.length} missing, ${result.changed.length} changed, ${result.extra.length} added`,
  );
  return result;
}
