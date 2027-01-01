/**
 * Collecting: walk through files and folders, detect the kind, read metadata and
 * checksum, form time evidence and a device guess. The result is
 * an import plan that the UI shows before it is taken into the project.
 *
 * Context: first step of the app. `apps/desktop/src/main/ipc/sessions.ts` calls `scanPaths` (read only) and then
 * `applyImport` (writes devices, sources (`sources`) and time evidence (`TimeEvidence`) into the project file). The
 * lower part of the file belongs to “Zeitbelege neu lesen” (re-read time evidence) in the device menu
 * (`apps/desktop/src/main/ipc/sync.ts`, IPC `rereadDevice`): `rereadSource`, `rereadChanges`, `applyReread`. Building
 * blocks: `classify.ts` (kind), `probe.ts` (metadata), `evidence.ts` and `clip-times.ts` (time evidence), `hash.ts`
 * (checksum), all in `packages/media/src/`.
 */
import { readdir, stat } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import {
  convertEpochMsToPlainDateTimeMs,
  isPDFName,
  type Device,
  type Id,
  type ProjectStore,
  type Source,
  type SourceKind,
} from "@feldspur/core";
import { classify, getFilenameFamily, isIgnored, isShownInApp, isVideoCodecShownInApp } from "./classify.ts";
import {
  isEvidenceUsefulFor,
  getEvidenceFromExif,
  getEvidenceFromFilename,
  getEvidenceFromMediaTags,
  type EvidenceDraft,
} from "./evidence.ts";
import { refineClipTimes } from "./clip-times.ts";
import { computeFileSha256 } from "./hash.ts";
import { log, logSince, logSize } from "../log.ts";
import { countPDFPages } from "../pdf-pages.ts";
import { probeMedia, readImageExif, type ImageExif, type MediaProbe } from "./probe.ts";
import { defineErrors, type ErrorsOf, FeldspurError, defineOutsideError } from "@feldspur/core/errors";
import { toMilliseconds, type PlainDateTimeRange } from "@feldspur/core/time";

/** A read file in the import plan: everything `applyImport` needs to make a source (`Source`) from it. */
export interface ImportCandidate {
  path: string;
  fileName: string;
  sizeBytes: number;
  sha256: string;
  sourceKind: SourceKind;
  /** Length in ms; null for everything except audio and video or if it was not readable. */
  durationMs: number | null;
  /** Raw metadata: `media` (ffprobe, `MediaProbe`) and/or `exif` (`ImageExif`). */
  metadata: Record<string, unknown>;
  /** Device guess: same key = same device. */
  deviceKey: string;
  deviceLabel: string;
  /** Time evidence from metadata and file name; empty for diary and notes. */
  evidence: EvidenceDraft[];
  /** What reading the file could not find out; the UI writes the sentence. */
  warnings: ImportWarningKind[];
  /** How many pages a PDF has (= its scan pages); null for any other file and for a PDF pdf.js cannot open. */
  pdfPageCount: number | null;
}

/** State while collecting, for progress bar and remaining time. */
export interface ScanProgress {
  /** First search files (count grows), then read and check each one. */
  phase: "listing" | "reading";
  /** Files read completely. */
  done: number;
  /** While searching: found so far. While reading: all. */
  total: number;
  /** Bytes read of all files (checksums dominate the duration). */
  bytesDone: number;
  bytesTotal: number;
  /** File currently being read (empty when done). */
  path: string;
  /** Of those, taken over from an earlier, cancelled attempt without reading again. */
  reused: number;
  /** Bytes of these taken-over files (do not count as read for the remaining time). */
  bytesReused: number;
  /** What has been read so far, per source kind, with devices and time span (issue #197); empty while searching. */
  found: ScanTally;
}

/**
 * Summary of read files (issue #197): count per source kind, guessed devices and the time span of the recordings “laut
 * Gerätezeit” (by device time), i.e. before any syncing of the clocks. Everything comes from what collecting reads
 * anyway; nothing extra is read for it.
 */
export interface ScanTally {
  fileCountBySourceKind: Partial<Record<SourceKind, number>>;
  /** Distinct device guesses (`deviceKey`). */
  devices: number;
  /**
   * Earliest start and latest end as date and time at the session's place (`PlainDateTimeMs`); null as long as no file
   * carries a time.
   */
  startPlainDateTimeMs: number | null;
  endPlainDateTimeMs: number | null;
  /** Sum of the lengths of all audio and video recordings in ms (0 if no length was readable). */
  durationMs: number;
}

export interface ScanOptions {
  onProgress?: (progress: ScanProgress) => void;
  /** Time zone of the session: time values marked as UTC count for `found` in this zone's date and time. */
  timeZone?: string;
  /** Cancel: scanPaths then throws an AbortError and returns nothing. */
  abortSignal?: AbortSignal;
  /** Files already read completely; a second attempt takes them over as long as they are unchanged. */
  cache?: ScanCache;
  /**
   * A file or folder could not be read. Without this callback the whole collecting aborts; with it the file is skipped
   * and reported as an error (`media/import.fileUnreadable` or `.folderUnreadable`, with the system's error as the
   * cause). Whoever collects them all reports them at the end as one aggregate error.
   */
  onSkipped?: (path: string, error: FeldspurError) => void;
}

export interface ApplyImportOptions {
  /** Person to whom newly created devices are assigned. */
  personId?: Id | null;
}

export interface ApplyImportResult {
  sources: Source[];
  devicesCreated: Device[];
  /** Files already present in the session (same checksum). */
  duplicates: { candidate: ImportCandidate; existing: Source }[];
  /**
   * Already collected sources whose read time evidence was sharpened together with the new clips of the same device
   * (end of recording, camera timecode; issue #150).
   */
  refreshed: number;
}

/** What a source's original file says: its metadata and the time evidence read from it. */
export interface SourceFileMetadata {
  source: Source;
  metadata: Record<string, unknown>;
  evidence: EvidenceDraft[];
}

/** Found file before reading; size and modification time serve as the key in the `ScanCache`. */
interface Listed {
  path: string;
  size: number;
  mtimeMs: number;
}

const E = defineErrors("media/import", {
  fileUnreadable: defineOutsideError<{ fileName: string }>(),
  folderUnreadable: defineOutsideError<{ folderName: string }>(),
  /** ffprobe could not read the audio or video file: damaged or copied only in part. */
  fileDamaged: defineOutsideError<{ fileName: string }>(),
});
/** Errors from this module; their texts are in `apps/desktop/src/renderer/errors/texts/`. */
export type ImportErrors = ErrorsOf<typeof E>;

/**
 * What reading a file can fail to find out without the file being skipped. The value is the wording for the work log;
 * the UI has its own sentence per key.
 */
export const IMPORT_WARNINGS = {
  /** ffprobe read the file, but it names no length. */
  durationUnreadable: "length unreadable",
  /** Neither metadata nor file name carry a time; the source has no position yet. */
  noTime: "no time found",
  /**
   * A format the app window cannot show or play (HEIC, TIFF, AVI, MTS, …; handbook “Formate”). Taken over all the same:
   * time, checksum and the export (ffmpeg) do not need the window; to look at it in Feldspur, the researcher converts
   * it.
   */
  notShownInApp: "format not shown in the app window",
} as const satisfies Record<string, string>;

/** The kinds of things reading a file could not find out: the keys of `IMPORT_WARNINGS`. */
export type ImportWarningKind = keyof typeof IMPORT_WARNINGS;

/**
 * Kinds with a device of their own; diary and notes go to collective devices and do not count as a “recognized device”.
 */
const DEVICE_KINDS = new Set<SourceKind>(["video", "audio", "photo", "gps"]);

const EMPTY_TALLY: ScanTally = {
  fileCountBySourceKind: {},
  devices: 0,
  startPlainDateTimeMs: null,
  endPlainDateTimeMs: null,
  durationMs: 0,
};

/** Name of a guessed device if the metadata name no model. */
const SOURCE_KIND_DEVICE_LABEL: Partial<Record<SourceKind, string>> = {
  video: "Kamera",
  audio: "Audiorekorder",
  photo: "Fotos",
  gps: "GPS",
  note: "Notizen",
};

/** Evidence that was read from the file and may therefore be replaced when reading again. */
const READ_KINDS = new Set(["metadata", "filename"]);

/** Take the import plan into the session: assign or create devices, store sources and evidence. */
export function applyImport(
  store: ProjectStore,
  sessionId: Id,
  candidates: ImportCandidate[],
  options: ApplyImportOptions = {},
): ApplyImportResult {
  return store.transaction(() => {
    const devices = new Map(store.listDevices(sessionId).map((device) => [device.matchKey, device]));
    const result: ApplyImportResult = { sources: [], devicesCreated: [], duplicates: [], refreshed: 0 };
    const seen = new Map<string, Source>();
    // Sharpen time evidence per device (end instead of start of recording, camera timecode), together with the already
    // collected clips of the same device: whoever collects bit by bit gets the same positions as all at once.
    const earlier = findEarlierClips(store, sessionId, candidates, devices);
    const refinedAll = refineClipTimes(
      [...candidates, ...earlier.map((clip) => clip.candidate)],
      (key) => devices.get(key)?.stampMeaning ?? "auto",
    );
    const refreshPlan = planReplacements(
      store,
      sessionId,
      earlier.map((clip) => clip.fileMetadata),
      refinedAll.slice(candidates.length).map((candidate) => candidate.evidence),
    );
    for (const replacement of refreshPlan) {
      for (const evidence of replacement.gone) store.deleteEvidence(evidence.id);
      for (const draft of replacement.added) store.addEvidence({ ...draft, sourceId: replacement.source.id });
    }
    result.refreshed = refreshPlan.filter((replacement) => replacement.gone.length || replacement.added.length).length;
    for (const replacement of refreshPlan)
      if (replacement.gone.length || replacement.added.length)
        log(
          "collect",
          `sharpens time evidence of ${replacement.source.label} (${replacement.gone.length} replaced, ${replacement.added.length} new)`,
        );
    // Chronologically by best evidence, so the short labels follow the order in the field.
    const ordered = refinedAll
      .slice(0, candidates.length)
      .toSorted(
        (candidateA, candidateB) =>
          (candidateA.evidence[0]?.plainDateTimeMs ?? Infinity) -
            (candidateB.evidence[0]?.plainDateTimeMs ?? Infinity) ||
          candidateA.fileName.localeCompare(candidateB.fileName),
      );
    for (const candidate of ordered) {
      const existing = store.findSourceBySha(sessionId, candidate.sha256) ?? seen.get(candidate.sha256);
      if (existing) {
        log("collect", `already in the session (same checksum as ${existing.fileName}): ${candidate.path}`);
        result.duplicates.push({ candidate, existing });
        continue;
      }
      let device = devices.get(candidate.deviceKey);
      if (!device) {
        device = store.addDevice({
          sessionId,
          label: candidate.deviceLabel,
          matchKey: candidate.deviceKey,
          personId: options.personId ?? null,
        });
        devices.set(candidate.deviceKey, device);
        result.devicesCreated.push(device);
        log("collect", `creates device “${device.label}”`);
      }
      const source = store.addSource({
        sessionId,
        deviceId: device.id,
        sourceKind: candidate.sourceKind,
        title: candidate.fileName,
        originalPath: candidate.path,
        fileName: candidate.fileName,
        sizeBytes: candidate.sizeBytes,
        sha256: candidate.sha256,
        durationMs: candidate.durationMs,
        metadata: candidate.metadata,
      });
      for (const draft of candidate.evidence) store.addEvidence({ ...draft, sourceId: source.id });
      if (candidate.pdfPageCount !== null) store.saveScanPageCount(source.id, source.sha256, candidate.pdfPageCount);
      log(
        "collect",
        `takes over ${source.label} ${candidate.path} (${candidate.evidence.length} ${candidate.evidence.length === 1 ? "time evidence" : "pieces of time evidence"})`,
      );
      seen.set(candidate.sha256, source);
      result.sources.push(source);
    }
    const timeZone = store.getSession(sessionId).timeZone;
    // Only for newly created devices: if the files point to local time, switch off “Zeitstempel sind UTC”.
    result.devicesCreated = result.devicesCreated.map((createdDevice) => {
      const own = ordered.filter((candidate) => candidate.deviceKey === createdDevice.matchKey);
      return isLocalStampLikely(own, timeZone) || isCameraZoneDifferent(own, timeZone)
        ? store.updateDevice(createdDevice.id, { timestampsAreUTC: false })
        : createdDevice;
    });
    return result;
  });
}

/**
 * Results of completely read files, per path, size and modification time. If the file changes, the key no longer
 * matches and it is read again. Lives in memory, not in the project.
 */
export class ScanCache {
  private readonly known = new Map<string, ImportCandidate>();
  get(file: Listed): ImportCandidate | undefined {
    return this.known.get(getStampKey(file));
  }
  set(file: Listed, candidate: ImportCandidate): void {
    this.known.set(getStampKey(file), candidate);
  }
  get size(): number {
    return this.known.size;
  }
}

/**
 * Summary over read files, for the progress while collecting. Clip times are sharpened beforehand as when applying
 * (`refineClipTimes`: stamp at the end of recording, camera timecode). It remains an approximation nonetheless: reading
 * does not know existing devices with their own setting (“Zeitstempel sind UTC”).
 */
export function tallyCandidates(candidates: readonly ImportCandidate[], timeZone?: string): ScanTally {
  const refined = refineClipTimes([...candidates]);
  const groups = new Map<string, ImportCandidate[]>();
  for (const candidate of refined) {
    const own = groups.get(candidate.deviceKey);
    if (own) own.push(candidate);
    else groups.set(candidate.deviceKey, [candidate]);
  }
  const local = new Set(
    timeZone ? [...groups].filter(([, own]) => isLocalStampLikely(own, timeZone)).map(([key]) => key) : [],
  );
  const fileCountBySourceKind: Partial<Record<SourceKind, number>> = {};
  const devices = new Set<string>();
  let startPlainDateTimeMs: number | null = null;
  let endPlainDateTimeMs: number | null = null;
  let durationMs = 0;
  for (const candidate of refined) {
    fileCountBySourceKind[candidate.sourceKind] = (fileCountBySourceKind[candidate.sourceKind] ?? 0) + 1;
    if (DEVICE_KINDS.has(candidate.sourceKind)) devices.add(candidate.deviceKey);
    durationMs += candidate.durationMs ?? 0;
    const candidateRange = getCandidatePlainDateTimeRange(candidate, timeZone, local.has(candidate.deviceKey));
    if (candidateRange) {
      startPlainDateTimeMs = Math.min(startPlainDateTimeMs ?? Infinity, candidateRange.startPlainDateTimeMs);
      endPlainDateTimeMs = Math.max(endPlainDateTimeMs ?? -Infinity, candidateRange.endPlainDateTimeMs);
    }
  }
  return { fileCountBySourceKind, devices: devices.size, startPlainDateTimeMs, endPlainDateTimeMs, durationMs };
}

/** Only the paths of all files that collecting would read. */
export async function findFiles(paths: string[]): Promise<string[]> {
  return (await findFilesWithStats(paths)).map((file) => file.path);
}

/** Device guess as when collecting: model from the metadata, otherwise file name family; diary its own device. */
export function guessDevice(
  fileName: string,
  sourceKind: SourceKind,
  exif: ImageExif | null,
  probe: MediaProbe | null,
): { key: string; label: string } {
  if (sourceKind === "diary") return { key: "diary", label: "Tagebuch" };
  const make = exif?.make ?? probe?.tags["com.apple.quicktime.make"] ?? probe?.tags["make"];
  const model = exif?.model ?? probe?.tags["com.apple.quicktime.model"] ?? probe?.tags["model"];
  if (model) {
    const label = make && !model.toLowerCase().startsWith(make.toLowerCase()) ? `${make} ${model}` : model;
    return { key: `model:${label.toLowerCase()}`, label };
  }
  const family = getFilenameFamily(fileName);
  const prefix = getFamilyPrefix(family);
  const base = SOURCE_KIND_DEVICE_LABEL[sourceKind] ?? "Gerät";
  return { key: `family:${family.toLowerCase()}`, label: prefix ? `${base} ${prefix}` : base };
}

/** Read one file: kind, metadata, time evidence, device guess and checksum (the whole file is read). */
export async function inspectFile(
  path: string,
  options: { abortSignal?: AbortSignal; onBytes?: (bytes: number) => void } = {},
): Promise<ImportCandidate> {
  const fileName = basename(path);
  const stats = await stat(path);
  const warnings: ImportWarningKind[] = [];
  let sourceKind = classify(fileName);
  if (!isShownInApp(fileName)) warnings.push("notShownInApp");
  let probe: MediaProbe | null = null;
  let exif: ImageExif | null = null;

  if (sourceKind === "video" || sourceKind === "audio") {
    try {
      probe = await probeMedia(path, { abortSignal: options.abortSignal });
      // Video extension, but only an audio track: treat as an audio recording.
      if (sourceKind === "video" && !probe.hasVideo && probe.hasAudio) sourceKind = "audio";
      if (probe.durationMs === null) warnings.push("durationUnreadable");
    } catch (error) {
      options.abortSignal?.throwIfAborted();
      log("collect", `${fileName}: ffprobe: ${getErrorLine(error)}`);
      // Without ffprobe nothing is damaged: that error goes on as it is.
      if (error instanceof FeldspurError && error.code === "media/process.toolNotStarted") throw error;
      throw E.fileDamaged({ fileName }, { cause: error });
    }
    if (sourceKind === "video" && !isVideoCodecShownInApp(probe.videoCodec) && !warnings.includes("notShownInApp")) {
      warnings.push("notShownInApp");
    }
  } else if (sourceKind === "photo" || sourceKind === "diary") {
    exif = await readImageExif(path);
    // Second estimate, now with EXIF: an image with camera data is a photo, even if the name sounds like a scan.
    sourceKind = classify(fileName, { hasCameraExif: !!(exif?.model || exif?.dateTimeOriginal) });
  }

  const pdfPageCount = isPDFName(fileName) ? await findPDFPageCount(path) : null;
  const evidence = isEvidenceUsefulFor(sourceKind) ? getTimeEvidence(fileName, probe, exif) : [];
  if (isEvidenceUsefulFor(sourceKind) && evidence.length === 0) warnings.push("noTime");

  const device = guessDevice(fileName, sourceKind, exif, probe);
  const metadata: Record<string, unknown> = {};
  if (probe) metadata.media = probe;
  if (exif) metadata.exif = exif;

  return {
    path,
    fileName,
    sizeBytes: stats.size,
    sha256: await computeFileSha256(path, options),
    sourceKind,
    durationMs: sourceKind === "video" || sourceKind === "audio" ? (probe?.durationMs ?? null) : null,
    metadata,
    deviceKey: device.key,
    deviceLabel: device.label,
    evidence,
    warnings,
    pdfPageCount,
  };
}

/**
 * Collect files and folders. Only reads, changes nothing: a cancellation (signal) leaves nothing behind, and only
 * applyImport writes into the project, in one go.
 */
export async function scanPaths(paths: string[], options: ScanOptions = {}): Promise<ImportCandidate[]> {
  const started = performance.now();
  const files = await findFilesWithStats(paths, options);
  const bytesTotal = files.reduce((byteSum, file) => byteSum + file.size, 0);
  log("collect", `${files.length} files found (${logSize(bytesTotal)}) in ${paths.join(", ")}`);
  const out: ImportCandidate[] = [];
  let bytesDone = 0;
  let reused = 0;
  let bytesReused = 0;
  let last = 0;
  // Only rebuild the summary when a file was added (not on every byte report).
  let reportListingProgress = EMPTY_TALLY;
  let foundFor = 0;
  const report = (done: number, path: string, extra = 0, force = false) => {
    const now = Date.now();
    if (!force && now - last < 150) return;
    last = now;
    if (foundFor !== out.length) {
      reportListingProgress = tallyCandidates(out, options.timeZone);
      foundFor = out.length;
    }
    options.onProgress?.({
      phase: "reading",
      done,
      total: files.length,
      bytesDone: bytesDone + extra,
      bytesTotal,
      path,
      reused,
      bytesReused,
      found: reportListingProgress,
    });
  };
  for (const [index, file] of files.entries()) {
    options.abortSignal?.throwIfAborted();
    const known = options.cache?.get(file);
    if (known) {
      log("collect", `unchanged since the last read, taken over: ${file.path}`);
      out.push(known);
      reused++;
      bytesReused += file.size;
      bytesDone += file.size;
      report(index + 1, file.path);
      continue;
    }
    report(index, file.path, 0, true);
    const fileStarted = performance.now();
    log("collect", `reads ${file.path} (${logSize(file.size)})`);
    try {
      const candidate = await inspectFile(file.path, {
        abortSignal: options.abortSignal,
        onBytes: (bytesRead) => report(index, file.path, bytesRead),
      });
      options.cache?.set(file, candidate);
      out.push(candidate);
      log("collect", `  ${formatCandidate(candidate)}, ${logSince(fileStarted)}`);
    } catch (error) {
      options.abortSignal?.throwIfAborted();
      if (!options.onSkipped) throw error;
      log("collect", `skipped ${file.path}: ${getErrorReason(error)}`);
      // A damaged file keeps its own reason; anything else could not be read at all.
      const hasOwnReason = error instanceof FeldspurError && E.fileDamaged.is(error);
      options.onSkipped(
        file.path,
        hasOwnReason ? error : E.fileUnreadable({ fileName: basename(file.path) }, { cause: error }),
      );
    }
    bytesDone += file.size;
  }
  report(files.length, "", 0, true);
  log("collect", `${out.length} files read (${reused} taken over unchanged) in ${logSince(started)}`);
  return out;
}

/**
 * Does a device write local time into fields marked as UTC? Checkable if the file name also carries a
 * time of day: if the stamp as written is close to the file name, but not when converted, it is local time. The
 * majority of a device's files decides; without a hint UTC applies.
 */
export function isLocalStampLikely(candidates: ImportCandidate[], timeZone: string): boolean {
  const NEAR = toMilliseconds({ minutes: 5 });
  let local = 0;
  let utc = 0;
  for (const candidate of candidates) {
    const named = candidate.evidence.find((evidence) => evidence.evidenceKind === "filename");
    // A name in UTC (Pixel) is no good as a local-time comparison.
    if (!named || (named.epochMs !== null && named.epochMs !== undefined)) continue;
    for (const evidence of candidate.evidence) {
      if (evidence.evidenceKind !== "metadata" || evidence.epochMs === null || evidence.epochMs === undefined) continue;
      // The start is compared: a stamp at the end of recording (see clip-times.ts) computed back by the length.
      const atMediaMs = evidence.atMediaMs ?? 0;
      const asWritten = Math.abs(evidence.plainDateTimeMs - atMediaMs - named.plainDateTimeMs);
      const converted = Math.abs(
        convertEpochMsToPlainDateTimeMs(evidence.epochMs, timeZone) - atMediaMs - named.plainDateTimeMs,
      );
      if (Math.abs(asWritten - converted) < NEAR) continue; // time zone UTC or no difference
      if (asWritten <= NEAR && asWritten < converted) local++;
      else if (converted <= NEAR) utc++;
    }
  }
  return local > utc;
}

/**
 * If a camera's recording XML names a time zone other than the session's (e.g. +01:00 in summer in Germany), usually
 * only the zone is set wrongly, but the clock is set to local time. Then the time of day applies as written; the zone
 * is recorded in the time evidence, and the device menu can switch to UTC.
 */
export function isCameraZoneDifferent(candidates: ImportCandidate[], timeZone: string): boolean {
  return candidates.some((candidate) =>
    candidate.evidence.some(
      (evidence) =>
        evidence.evidenceKind === "metadata" &&
        evidence.detail.includes("Kamera-XML") &&
        evidence.epochMs != null &&
        evidence.plainDateTimeMs - evidence.epochMs !==
          convertEpochMsToPlainDateTimeMs(evidence.epochMs, timeZone) - evidence.epochMs,
    ),
  );
}

/**
 * Read a source's metadata and time evidence again from the original file, without checksum. For projects that were
 * collected with an older version (new time sources like camera timecode).
 */
export async function rereadSource(
  source: Source,
  options: { abortSignal?: AbortSignal } = {},
): Promise<SourceFileMetadata> {
  let probe: MediaProbe | null = null;
  let exif: ImageExif | null = null;
  if (source.sourceKind === "video" || source.sourceKind === "audio")
    probe = await probeMedia(source.originalPath, options);
  else if (source.sourceKind === "photo" || source.sourceKind === "diary")
    exif = await readImageExif(source.originalPath);
  const metadata: Record<string, unknown> = { ...source.metadata };
  if (probe) metadata.media = probe;
  if (exif) metadata.exif = exif;
  const evidence = isEvidenceUsefulFor(source.sourceKind) ? getTimeEvidence(source.fileName, probe, exif) : [];
  return { source, metadata, evidence };
}

/**
 * Apply freshly read time evidence: sharpen per device together (as when collecting), then replace only read evidence
 * (metadata, file name). Unchanged evidence keeps its id and whether it is switched on; anchors, announcements, manual
 * entries and decisions stay untouched. So do the device settings (UTC, time zone). Returns for how many sources
 * something changed.
 */
export function applyReread(store: ProjectStore, sessionId: Id, fileMetadataList: SourceFileMetadata[]): number {
  const plan = rereadPlan(store, sessionId, fileMetadataList);
  return store.transaction(() => {
    for (const replacement of plan) {
      for (const evidence of replacement.gone) store.deleteEvidence(evidence.id);
      for (const draft of replacement.added) store.addEvidence({ ...draft, sourceId: replacement.source.id });
      if (replacement.metadataChanged) store.updateSource(replacement.source.id, { metadata: replacement.metadata });
    }
    return plan.filter((replacement) => replacement.gone.length || replacement.added.length).length;
  });
}

/**
 * Rebuild the time evidence read for a device from the metadata stored with its recordings, without opening a file: for
 * a setting that changes how they are read (`Device.stampMeaning`). Recordings without stored metadata (collected with
 * an old version) keep their evidence until “Zeitbelege neu lesen”.
 *
 * @returns For how many sources something changed.
 */
export function reapplyStored(store: ProjectStore, deviceId: Id): number {
  const device = store.getDevice(deviceId);
  const own = store.listSources(device.sessionId).filter((source) => source.deviceId === deviceId);
  return applyReread(
    store,
    device.sessionId,
    own.flatMap((source) => getStoredFileMetadata(source) ?? []),
  );
}

/** Does reading again change anything (in evidence or metadata)? */
export function rereadChanges(store: ProjectStore, sessionId: Id, fileMetadataList: SourceFileMetadata[]): boolean {
  return rereadPlan(store, sessionId, fileMetadataList).some(
    (replacement) => replacement.gone.length || replacement.added.length || replacement.metadataChanged,
  );
}

/**
 * Time span of a read file by device time: first time evidence; values marked as UTC in `timeZone`, unless the device
 * recognizably writes local time into it (`local`, as `applyImport` decides for new devices).
 */
/** Where a read file falls on the timeline by its first piece of time evidence; `null` without evidence. */
function getCandidatePlainDateTimeRange(
  candidate: ImportCandidate,
  timeZone: string | undefined,
  local: boolean,
): PlainDateTimeRange | null {
  const firstEvidence = candidate.evidence[0];
  if (!firstEvidence) return null;
  const at =
    firstEvidence.epochMs !== null && timeZone && !local
      ? convertEpochMsToPlainDateTimeMs(firstEvidence.epochMs, timeZone)
      : firstEvidence.plainDateTimeMs;
  const startPlainDateTimeMs = at - firstEvidence.atMediaMs;
  return { startPlainDateTimeMs, endPlainDateTimeMs: startPlainDateTimeMs + (candidate.durationMs ?? 0) };
}

function getStampKey(file: Listed) {
  return `${file.path}|${file.size}|${file.mtimeMs}`;
}

/** All files under `paths`, each only once, even if paths overlap. */
async function findFilesWithStats(paths: string[], options: ScanOptions = {}): Promise<Listed[]> {
  const out: Listed[] = [];
  let last = 0;
  const reportListingProgress = () => {
    const now = Date.now();
    if (now - last < 150) return;
    last = now;
    options.onProgress?.({
      phase: "listing",
      done: 0,
      total: out.length,
      bytesDone: 0,
      bytesTotal: 0,
      path: out.at(-1)?.path ?? "",
      reused: 0,
      bytesReused: 0,
      found: EMPTY_TALLY,
    });
  };
  for (const givenPath of paths) await walk(givenPath, out, options, reportListingProgress);
  const seen = new Set<string>();
  return out.filter((file) => !seen.has(file.path) && !!seen.add(file.path));
}

/** Collect a file or folder (with all subfolders) into `out`; `found` reports each find for the progress. */
async function walk(path: string, out: Listed[], options: ScanOptions, found: () => void): Promise<void> {
  options.abortSignal?.throwIfAborted();
  let stats;
  try {
    stats = await stat(path);
  } catch (error) {
    if (!options.onSkipped) throw error;
    log("collect", `skipped ${path}: ${getErrorReason(error)}`);
    options.onSkipped(path, E.fileUnreadable({ fileName: basename(path) }, { cause: error }));
    return;
  }
  if (stats.isDirectory()) {
    let entries: string[];
    try {
      entries = (await readdir(path)).sort((a, b) => a.localeCompare(b));
    } catch (folderError) {
      if (!options.onSkipped) throw folderError;
      log("collect", `folder skipped ${path}: ${getErrorReason(folderError)}`);
      options.onSkipped(path, E.folderUnreadable({ folderName: basename(path) }, { cause: folderError }));
      return;
    }
    log("collect", `searches folder ${path} (${entries.length} entries)`);
    for (const entryName of entries) {
      if (isIgnored(entryName)) log("collect", `ignores ${join(path, entryName)} (system or sidecar file)`);
      else await walk(join(path, entryName), out, options, found);
    }
  } else if (stats.isFile() && !isIgnored(basename(path))) {
    out.push({ path: resolve(path), size: stats.size, mtimeMs: stats.mtimeMs });
    found();
  }
}

/** Short reason for the log why a file or folder was not readable. */
function getErrorReason(error: unknown) {
  const code = (error as NodeJS.ErrnoException).code;
  if (code === "ENOENT") return "not found";
  if (code === "EACCES" || code === "EPERM") return "no read permission";
  return getErrorLine(error);
}

/** First line of what an error tells development: for ffmpeg the start of the error output. */
function getErrorLine(error: unknown) {
  const text =
    error instanceof FeldspurError
      ? (error.detail ?? error.message)
      : error instanceof Error
        ? error.message
        : String(error);
  return text.split("\n")[0] ?? text;
}

/** Letters at the start of the file name family: "C####.mp4" → "C", "IMG_########_######.jpg" → "IMG". */
function getFamilyPrefix(family: string): string {
  return (
    family
      .replace(/[#].*$/, "")
      .replace(/\.[a-z0-9]{2,4}$/i, "")
      // Do not strip trailing characters with “[…]+$”: that checks long runs of them quadratically.
      .replace(/[^_\-\s.][_\-\s.]*$/, (lastCharacters) => lastCharacters[0]!)
      .replace(/^[_\-\s.]+$/, "")
  );
}

/** The page count of a PDF being collected; null if pdf.js cannot open it (it is collected all the same). */
async function findPDFPageCount(path: string): Promise<number | null> {
  try {
    return await countPDFPages(path);
  } catch (error) {
    log("collect", `${basename(path)}: cannot count its pages: ${getErrorLine((error as Error).cause)}`);
    return null;
  }
}

/** One line for the log: what came out of reading a file. */
function formatCandidate(candidate: ImportCandidate): string {
  const times =
    candidate.evidence.map((evidence) => `${evidence.evidenceKind} ${evidence.detail}`.trim()).join("; ") || "no time";
  const warn = candidate.warnings.length
    ? `, notes: ${candidate.warnings.map((warning) => IMPORT_WARNINGS[warning]).join("; ")}`
    : "";
  return `${candidate.sourceKind}, device “${candidate.deviceLabel}”, SHA-256 ${candidate.sha256.slice(0, 12)}…, time: ${times}${warn}`;
}

/**
 * Already collected clips of the devices that get new clips, as candidates (with the new ones' device key).
 * A device only counts if its stored evidence matches exactly what the stored metadata yield today. Otherwise it comes
 * from an older version or was read again; that stays with “Zeitbelege neu lesen” (re-read time evidence).
 */
function findEarlierClips(
  store: ProjectStore,
  sessionId: Id,
  candidates: ImportCandidate[],
  devices: Map<string, Device>,
): { fileMetadata: SourceFileMetadata; candidate: ImportCandidate }[] {
  const keys = new Set(
    candidates
      .filter((candidate) => candidate.sourceKind === "audio" || candidate.sourceKind === "video")
      .map((candidate) => candidate.deviceKey),
  );
  const shas = new Set(candidates.map((candidate) => candidate.sha256));
  const sources = store.listSources(sessionId);
  const out: { fileMetadata: SourceFileMetadata; candidate: ImportCandidate }[] = [];
  for (const key of keys) {
    const device = devices.get(key);
    if (!device) continue;
    const own = sources.filter(
      (source) => source.deviceId === device.id && (source.sourceKind === "audio" || source.sourceKind === "video"),
    );
    const fileMetadataList = own.flatMap((source) => getStoredFileMetadata(source) ?? []);
    if (!fileMetadataList.length || fileMetadataList.length !== own.length) continue;
    if (
      rereadPlan(store, sessionId, fileMetadataList).some(
        (replacement) => replacement.gone.length || replacement.added.length,
      )
    )
      continue;
    // Do not count files collected twice twice (they would overlap themselves).
    for (const fileMetadata of fileMetadataList)
      if (!shas.has(fileMetadata.source.sha256)) out.push({ fileMetadata, candidate: toCandidate(fileMetadata, key) });
  }
  return out;
}

/**
 * Already collected source in the form of a candidate, so `refineClipTimes` can include it. The device's id serves as
 * the device key (without device, the source's).
 */
function toCandidate(
  fileMetadata: SourceFileMetadata,
  deviceKey = fileMetadata.source.deviceId ?? fileMetadata.source.id,
): ImportCandidate {
  return {
    path: fileMetadata.source.originalPath,
    fileName: fileMetadata.source.fileName,
    sizeBytes: fileMetadata.source.sizeBytes,
    sha256: fileMetadata.source.sha256,
    sourceKind: fileMetadata.source.sourceKind,
    durationMs: fileMetadata.source.durationMs,
    metadata: fileMetadata.metadata,
    deviceKey,
    deviceLabel: "",
    evidence: fileMetadata.evidence,
    warnings: [],
    pdfPageCount: null,
  };
}

/** What “Zeitbelege neu lesen” (re-read time evidence) would change, without writing it. */
function rereadPlan(store: ProjectStore, sessionId: Id, fileMetadataList: SourceFileMetadata[]) {
  // Here the device's id is the device key (`toCandidate`).
  const settled = new Map(store.listDevices(sessionId).map((device) => [device.id, device.stampMeaning]));
  const refined = refineClipTimes(
    fileMetadataList.map((fileMetadata) => toCandidate(fileMetadata)),
    (id) => settled.get(id) ?? "auto",
  );
  return planReplacements(
    store,
    sessionId,
    fileMetadataList,
    refined.map((candidate) => candidate.evidence),
  );
}

/**
 * Rebuild the time evidence of an already collected source from the stored metadata, without opening the file.
 * Only for audio and video with a stored media probe; otherwise `null`.
 */
function getStoredFileMetadata(source: Source): SourceFileMetadata | null {
  if (source.sourceKind !== "audio" && source.sourceKind !== "video") return null;
  const probe = source.metadata.media as MediaProbe | undefined;
  if (!probe) return null;
  return { source, metadata: source.metadata, evidence: getTimeEvidence(source.fileName, probe, null) };
}

/** Time evidence of a file from metadata, EXIF and file name (before matching across all clips of a device). */
function getTimeEvidence(fileName: string, probe: MediaProbe | null, exif: ImageExif | null): EvidenceDraft[] {
  const metadataEvidence = [...(probe ? getEvidenceFromMediaTags(probe) : []), ...getEvidenceFromExif(exif)];
  return [
    ...metadataEvidence,
    ...getEvidenceFromFilename(fileName, { metadataPlainDateTimeMs: metadataEvidence[0]?.plainDateTimeMs }),
  ];
}

/** What changes in read evidence (metadata, file name) if `freshAll[index]` applies for `fileMetadataList[index]`. */
function planReplacements(
  store: ProjectStore,
  sessionId: Id,
  fileMetadataList: SourceFileMetadata[],
  freshAll: EvidenceDraft[][],
) {
  const all = store.listEvidence(sessionId);
  return fileMetadataList.map((fileMetadata, index) => {
    const fresh = freshAll[index]!;
    const old = all.filter(
      (evidence) => evidence.sourceId === fileMetadata.source.id && READ_KINDS.has(evidence.evidenceKind),
    );
    const freshKeys = new Set(fresh.map(getEvidenceKey));
    const oldKeys = new Set(old.map(getEvidenceKey));
    return {
      source: fileMetadata.source,
      metadata: fileMetadata.metadata,
      gone: old.filter((evidence) => !freshKeys.has(getEvidenceKey(evidence))),
      added: fresh.filter((evidence) => !oldKeys.has(getEvidenceKey(evidence))),
      metadataChanged: JSON.stringify(fileMetadata.metadata) !== JSON.stringify(fileMetadata.source.metadata),
    };
  });
}

/** Two pieces of evidence with the same key count as the same (comparison old against freshly read). */
function getEvidenceKey(evidence: EvidenceDraft) {
  return [
    evidence.evidenceKind,
    evidence.clock,
    evidence.atMediaMs,
    evidence.plainDateTimeMs,
    evidence.epochMs ?? "",
    evidence.uncertaintyMs,
    evidence.detail,
    evidence.raw,
  ].join("|");
}
