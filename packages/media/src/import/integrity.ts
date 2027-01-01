/**
 * Checking and finding original files again (issues #70, #74).
 *
 * Feldspur never changes originals and stores path, size and SHA-256 when collecting. Here it is checked whether the
 * file is still there and still the same, and a moved file is found again via size and checksum. A path is only taken
 * over if the checksum matches: an equal name alone is never enough.
 *
 * Check results are neither research data nor time evidence: they are not written into the project file.
 *
 * Context: everything here is called by the main process (`apps/desktop/src/main/originals/originals.ts`). The quick check
 * (`getQuickFileCheck`) provides the state for the view and the guard before the export, the full one (`checkSources`)
 * runs when researchers have the originals checked or searched (`apps/desktop/src/renderer/project/originals/Originals.tsx`).
 * `findOriginals` and `verifyOriginal` serve relinking, `getExportVerdict` decides what blocks an export.
 */
import { stat, readdir } from "node:fs/promises";
import { statSync } from "node:fs";
import { basename, join } from "node:path";
import type { Id, Source } from "@feldspur/core";
import { computeFileSha256, type HashOptions } from "./hash.ts";
import { log } from "../log.ts";

/**
 * State of an original file:
 * - ok: size and checksum as when collecting
 * - unchecked: file there, size matches, checksum not computed yet
 * - changed: size or checksum different from when collecting
 * - missing: there is no file at the stored path
 * - unreadable: there, but not readable (permissions, folder instead of file, drive error)
 */
export type FileState = "ok" | "unchecked" | "changed" | "missing" | "unreadable";

/**
 * Why a file is not (or not yet known to be) the original, as values: the UI writes the sentence in its language. Sizes
 * in bytes.
 * - notFound: there is no file at the path
 * - notAFile: the path leads to a folder or something else that is not a file
 * - noAccess: there, but not readable; `code` is the system's error code (`EACCES`, `EIO` …) or empty
 * - size: the size differs from the one at collecting
 * - checksum: same size, but the SHA-256 differs
 */
export type Mismatch =
  | { kind: "notFound" }
  | { kind: "notAFile" }
  | { kind: "noAccess"; code: string }
  | { kind: "size"; found: number; expected: number }
  | { kind: "checksum" };

/** Check result for a source (`Source`). */
export interface FileCheck {
  sourceId: Id;
  state: FileState;
  /** Why the file is not the original; `null` while it may still be (`ok`, `unchecked`). */
  mismatch: Mismatch | null;
}

/** What a check knows about a file; serves as the key for already computed checksums. */
export interface FileStamp {
  path: string;
  /** Size in bytes. */
  size: number;
  /** Modification time according to the file system. */
  mtimeMs: number;
}

/** Result of `verifyOriginal`; `reason` says, as values, why the file is not the original. */
export type VerifyResult = { ok: true; stamp: FileStamp } | { ok: false; reason: Mismatch };

/** Result of `findOriginals`. */
export interface FindResult {
  /** Found and confirmed by checksum. */
  found: { sourceId: Id; path: string }[];
  /** Files with the same name that do not match (different size or checksum): not taken over. */
  rejected: { sourceId: Id; path: string; reason: Mismatch & { kind: "size" | "checksum" } }[];
  /** Files searched. */
  scanned: number;
  /** The search stopped at maxFiles. */
  truncated: boolean;
}

export interface FindOptions {
  cache?: HashCache;
  /** Look at at most this many files (protection against searching whole drives). */
  maxFiles?: number;
  /** At most this many levels of subfolders (default 8). */
  maxDepth?: number;
  onProgress?: (scanned: number, phase: "searching" | "checking", fileName: string) => void;
}

type Stat =
  | { ok: true; stamp: FileStamp }
  | { ok: false; state: "missing" | "unreadable"; mismatch: Mismatch & { kind: "notFound" | "notAFile" | "noAccess" } };

/** States in which the stored file is not (or no longer) the original. */
export const NEEDS_RELINK: ReadonlySet<FileState> = new Set(["missing", "unreadable", "changed"]);

/**
 * Computed checksums, so a second check (or the export right after the check) does not read videos hours long again.
 * Only valid as long as path, size and modification time stay the same.
 */
export class HashCache {
  private readonly known = new Map<string, string>();
  get(stamp: FileStamp): string | undefined {
    return this.known.get(getStampKey(stamp));
  }
  set(stamp: FileStamp, sha256: string): void {
    this.known.set(getStampKey(stamp), sha256);
  }
  /** Known checksum or, if there is none yet, read the file now and remember the result. */
  async hash(stamp: FileStamp, options: HashOptions = {}): Promise<string> {
    const hit = this.get(stamp);
    if (hit) return hit;
    const checksum = await computeFileSha256(stamp.path, options);
    this.set(stamp, checksum);
    return checksum;
  }
}

/**
 * Quick check without reading the file: there, size equal, and an already computed checksum if known.
 * Synchronous, so it can run while the view is built.
 */
export function getQuickFileCheck(source: Source, cache?: HashCache): FileCheck {
  const stats = statNow(source.originalPath);
  return judge(source, stats, stats.ok ? cache?.get(stats.stamp) : undefined);
}

/** Full check: existence, size and SHA-256. Reads every file once (the cache helps the second time). */
export async function checkSources(
  sources: Source[],
  options: {
    cache?: HashCache;
    onProgress?: (done: number, total: number, fileName: string) => void;
    /**
     * Bytes read across all files (already checked ones count immediately), for an even bar also with
     * a few large videos.
     */
    onBytes?: (done: number, total: number, fileName: string) => void;
    /** Aborts the check, also in the middle of a file (throws an AbortError). */
    abortSignal?: AbortSignal;
  } = {},
): Promise<FileCheck[]> {
  const cache = options.cache ?? new HashCache();
  const out: FileCheck[] = [];
  const totalBytes = sources.reduce((byteSum, source) => byteSum + source.sizeBytes, 0);
  let before = 0;
  for (const [index, source] of sources.entries()) {
    options.abortSignal?.throwIfAborted();
    options.onProgress?.(index, sources.length, source.fileName);
    options.onBytes?.(before, totalBytes, source.fileName);
    const stats = await statLater(source.originalPath);
    let hash: string | undefined;
    // Only read if the size matches: a different size is “changed” even without a checksum.
    if (stats.ok && stats.stamp.size === source.sizeBytes) {
      try {
        hash = await cache.hash(stats.stamp, {
          abortSignal: options.abortSignal,
          onBytes:
            options.onBytes && ((bytesRead) => options.onBytes!(before + bytesRead, totalBytes, source.fileName)),
        });
      } catch (error) {
        if (options.abortSignal?.aborted) throw error;
        const bad = toErrorStat(error);
        log("check", `${source.label} ${source.originalPath}: ${logText(bad.mismatch)}`);
        out.push({ sourceId: source.id, state: bad.state, mismatch: bad.mismatch });
        before += source.sizeBytes;
        continue;
      }
    }
    const verdict = judge(source, stats, hash);
    log(
      "check",
      `${source.label} ${source.originalPath}: ${verdict.state}${verdict.mismatch ? ` (${logText(verdict.mismatch)})` : ""}`,
    );
    out.push(verdict);
    before += source.sizeBytes;
  }
  options.onProgress?.(sources.length, sources.length, "");
  options.onBytes?.(totalBytes, totalBytes, "");
  return out;
}

/** Is the file at path exactly the original of src? Only then may the path be taken over. */
export async function verifyOriginal(source: Source, path: string, cache?: HashCache): Promise<VerifyResult> {
  const stats = await statLater(path);
  if (!stats.ok) return { ok: false, reason: stats.mismatch };
  if (stats.stamp.size !== source.sizeBytes) {
    return { ok: false, reason: { kind: "size", found: stats.stamp.size, expected: source.sizeBytes } };
  }
  let hash: string;
  try {
    hash = await (cache ?? new HashCache()).hash(stats.stamp);
  } catch (error) {
    return { ok: false, reason: toErrorStat(error).mismatch };
  }
  if (hash !== source.sha256) return { ok: false, reason: { kind: "checksum" } };
  return { ok: true, stamp: stats.stamp };
}

/**
 * Search for missing originals in a folder (with subfolders). Candidates are files of the same size, same name first;
 * only what the checksum confirms is taken over. That way a renamed file is found too, and a file with the same name
 * but different content is never taken over.
 */
export async function findOriginals(sources: Source[], folder: string, options: FindOptions = {}): Promise<FindResult> {
  const cache = options.cache ?? new HashCache();
  const maxFiles = options.maxFiles ?? 50_000;
  const maxDepth = options.maxDepth ?? 8;
  const wanted = new Set(sources.map((source) => source.sizeBytes));
  const names = new Set(sources.map((source) => source.fileName.toLowerCase()));
  const bySize = new Map<number, FileStamp[]>();
  const sameName: FileStamp[] = [];
  let scanned = 0;
  let truncated = false;

  // 1st pass, without reading a file: collect candidates of the same size and files with the same name.
  const walk = async (searchedFolder: string, depth: number): Promise<void> => {
    if (truncated) return;
    let entries;
    try {
      entries = await readdir(searchedFolder, { withFileTypes: true });
    } catch {
      return; // unreadable subfolder: keep searching
    }
    for (const entry of entries) {
      if (entry.name.startsWith(".")) continue; // hidden folders and files (.git, .Trash, ._x)
      const entryPath = join(searchedFolder, entry.name);
      if (entry.isDirectory()) {
        if (depth < maxDepth) await walk(entryPath, depth + 1);
        continue;
      }
      if (!entry.isFile()) continue;
      if (++scanned > maxFiles) {
        truncated = true;
        return;
      }
      if (scanned % 500 === 0) options.onProgress?.(scanned, "searching", entry.name);
      const isName = names.has(entry.name.toLowerCase());
      const stats = await statLater(entryPath);
      if (!stats.ok) continue;
      if (isName) sameName.push(stats.stamp);
      if (!wanted.has(stats.stamp.size)) continue;
      bySize.set(stats.stamp.size, [...(bySize.get(stats.stamp.size) ?? []), stats.stamp]);
    }
  };
  await walk(folder, 0);
  if (truncated) scanned = maxFiles;

  // 2nd pass: check the candidates per source by checksum. A found file only counts for one source
  // (`taken`), so two sources with the same content do not point to the same file.
  const found: FindResult["found"] = [];
  const rejected: FindResult["rejected"] = [];
  const taken = new Set<string>();
  let checked = 0;
  for (const source of sources) {
    const lower = source.fileName.toLowerCase();
    const candidates = (bySize.get(source.sizeBytes) ?? [])
      .filter((fileStamp) => !taken.has(fileStamp.path))
      .toSorted(
        (a, b) => Number(basename(b.path).toLowerCase() === lower) - Number(basename(a.path).toLowerCase() === lower),
      );
    let hit: string | null = null;
    for (const candidate of candidates) {
      options.onProgress?.(++checked, "checking", basename(candidate.path));
      let checksum: string;
      try {
        checksum = await cache.hash(candidate);
      } catch {
        continue;
      }
      if (checksum === source.sha256) {
        hit = candidate.path;
        break;
      }
    }
    if (hit) {
      taken.add(hit);
      log("originals", `${source.label} found: ${hit}`);
      found.push({ sourceId: source.id, path: hit });
      continue;
    }
    // Same name, but not the original: report it, so it is clear why nothing was taken over.
    for (const candidate of sameName.filter((fileStamp) => basename(fileStamp.path).toLowerCase() === lower)) {
      const reason: FindResult["rejected"][number]["reason"] =
        candidate.size === source.sizeBytes
          ? { kind: "checksum" }
          : { kind: "size", found: candidate.size, expected: source.sizeBytes };
      log("originals", `${source.label} not taken over: ${candidate.path} (${logText(reason)})`);
      rejected.push({ sourceId: source.id, path: candidate.path, reason });
    }
  }
  return { found, rejected, scanned, truncated };
}

/** Splits the check results for an export into blocks and warnings (see manual “Originaldateien”). */
export function getExportVerdict(
  sources: Source[],
  checks: FileCheck[],
  options: { video: boolean },
): { blocking: FileCheck[]; warnings: FileCheck[] } {
  const sourceKindById = new Map(sources.map((source) => [source.id, source.sourceKind]));
  const blocking: FileCheck[] = [];
  const warnings: FileCheck[] = [];
  for (const fileCheck of checks) {
    if (fileCheck.state === "ok" || fileCheck.state === "unchecked") continue;
    const sourceKind = sourceKindById.get(fileCheck.sourceId);
    // Without the file the export aborts: the session transcript needs images, the montage video audio and video.
    const needed =
      sourceKind === "photo" ||
      sourceKind === "diary" ||
      (options.video && (sourceKind === "audio" || sourceKind === "video"));
    if ((fileCheck.state === "missing" || fileCheck.state === "unreadable") && needed) blocking.push(fileCheck);
    else warnings.push(fileCheck);
  }
  return { blocking, warnings };
}

function getStampKey(stamp: FileStamp) {
  return `${stamp.path}|${stamp.size}|${stamp.mtimeMs}`;
}

/** A mismatch in a line of the log (English, for developers). */
function logText(mismatch: Mismatch): string {
  if (mismatch.kind === "size") return `size ${mismatch.found} instead of ${mismatch.expected} bytes`;
  if (mismatch.kind === "noAccess") return `not readable (${mismatch.code || "unknown"})`;
  return mismatch.kind;
}

/** Synchronous, only for `getQuickFileCheck` (runs while the view is built). Everything else uses `statLater`. */
function statNow(path: string): Stat {
  try {
    return toStat(path, statSync(path));
  } catch (error) {
    return toErrorStat(error);
  }
}

function toErrorStat(error: unknown): Stat & { ok: false } {
  const code = (error as NodeJS.ErrnoException).code;
  if (code === "ENOENT" || code === "ENOTDIR") return { ok: false, state: "missing", mismatch: { kind: "notFound" } };
  return { ok: false, state: "unreadable", mismatch: { kind: "noAccess", code: code ?? "" } };
}

function toStat(path: string, stats: { isFile(): boolean; size: number; mtimeMs: number }): Stat {
  if (!stats.isFile()) return { ok: false, state: "unreadable", mismatch: { kind: "notAFile" } };
  return { ok: true, stamp: { path, size: stats.size, mtimeMs: stats.mtimeMs } };
}

async function statLater(path: string): Promise<Stat> {
  try {
    return toStat(path, await stat(path));
  } catch (error) {
    return toErrorStat(error);
  }
}

/**
 * Verdict from what is known, from cheap to expensive: first there and readable, then the size, finally the checksum.
 * Without `hash` a file with a matching size stays “unchecked”, never “ok”.
 */
function judge(source: Source, stats: Stat, hash: string | undefined): FileCheck {
  const sourceId = source.id;
  if (!stats.ok) return { sourceId, state: stats.state, mismatch: stats.mismatch };
  if (stats.stamp.size !== source.sizeBytes) {
    return {
      sourceId,
      state: "changed",
      mismatch: { kind: "size", found: stats.stamp.size, expected: source.sizeBytes },
    };
  }
  if (hash === undefined) return { sourceId, state: "unchecked", mismatch: null };
  if (hash !== source.sha256) return { sourceId, state: "changed", mismatch: { kind: "checksum" } };
  return { sourceId, state: "ok", mismatch: null };
}
