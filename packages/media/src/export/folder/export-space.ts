/**
 * Is there enough disk space for an export? Checked before anything is written, so that a long export does not end
 * after hours on a full drive.
 *
 * Context: `export.ts` asks with what this export really writes; the error names what is missing how much, and the room
 * “Ausgabe” offers another folder or a smaller video.
 */
import { existsSync } from "node:fs";
import { readdir, stat, statfs } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { EXPORT_ERRORS } from "../export-errors.ts";
import type { ExportSpaceNeed } from "../export-files.ts";
import type { MontageFormat } from "../../montage/layout.ts";
import { log, logSize } from "../../log.ts";
import { getDeviceTracks, planShots } from "../../montage/montage-shots.ts";
import { estimateMontageBytes } from "../../montage/montage-size.ts";
import type { SessionTranscript } from "../../documents/session-transcript.ts";
import { createDiskFullError } from "../write-check.ts";

/** Something an export needs space for, and where. */
export interface SpaceNeed {
  folder: string;
  bytes: number;
  /** null: small files that nobody can do without; they are not named as the reason. */
  forWhat: ExportSpaceNeed | null;
}

/** The drive a folder lies on, with its free space. */
export interface DriveSpace {
  driveId: string;
  freeBytes: number;
}

const MEGABYTE_BYTES = 1024 ** 2;
/** The files besides video and copies: session transcript with images, viewer, tables, LIESMICH. */
const OTHER_FILES_BYTES = 50 * MEGABYTE_BYTES;
/** The size of the montage video is an estimate; this much more must be free. */
const ESTIMATE_MARGIN_FACTOR = 1.15;
/** Uncompressed sound in the working folder: 48 kHz, two channels, 16 bit (`montage-video.ts`). */
const PCM_BYTES_PER_SECOND = 48_000 * 2 * 2;

/**
 * Throws `media/export.notEnoughSpace` if a drive has too little space for what goes onto it; needs on the same drive
 * add up. The error names the largest of them.
 *
 * @param getDriveSpace For tests; by default the system is asked.
 */
export async function ensureSpace(
  spaceNeeds: readonly SpaceNeed[],
  getDriveSpace: (folder: string) => Promise<DriveSpace | null> = readDriveSpace,
): Promise<void> {
  const needsByDriveId = new Map<string, { freeBytes: number; spaceNeeds: SpaceNeed[] }>();
  for (const spaceNeed of spaceNeeds) {
    if (spaceNeed.bytes <= 0) continue;
    const driveSpace = await getDriveSpace(spaceNeed.folder);
    if (!driveSpace) continue;
    const { spaceNeeds: needsOnDrive } = needsByDriveId.get(driveSpace.driveId) ?? { spaceNeeds: [] };
    needsByDriveId.set(driveSpace.driveId, {
      freeBytes: driveSpace.freeBytes,
      spaceNeeds: [...needsOnDrive, spaceNeed],
    });
  }
  for (const { freeBytes, spaceNeeds: needsOnDrive } of needsByDriveId.values()) {
    const neededBytes = needsOnDrive.reduce((byteSum, spaceNeed) => byteSum + spaceNeed.bytes, 0);
    log("export", `space at ${needsOnDrive[0]!.folder}: needs ${logSize(neededBytes)}, free ${logSize(freeBytes)}`);
    if (neededBytes <= freeBytes) continue;
    const { forWhat } = needsOnDrive.toSorted((a, b) => b.bytes - a.bytes).find((spaceNeed) => spaceNeed.forWhat) ?? {};
    if (!forWhat) throw createDiskFullError();
    throw EXPORT_ERRORS.notEnoughSpace({ missingBytes: Math.ceil(neededBytes - freeBytes), forWhat });
  }
}

/**
 * What a montage video needs: itself in the export folder, its segments in the cache and the uncompressed sound of all
 * tracks in the working folder. What already lies in the cache counts as reusable; if it is not, the export still ends
 * with an understandable error, only later.
 *
 * @param options.sizeFactor What this computer learned about the size of the image; 1 without it.
 */
export async function getMontageVideoSpaceNeeds(
  sessionTranscript: SessionTranscript,
  outFolder: string,
  options: { format: MontageFormat; deviceTracks: boolean; cacheFolder: string | undefined; sizeFactor: number },
): Promise<SpaceNeed[]> {
  const shots = planShots(sessionTranscript, options.format.fps);
  const { sizeFactor } = options;
  const estimate = estimateMontageBytes(sessionTranscript, options.format, { shots, sizeFactor });
  const videoBytes = estimate.video + (options.deviceTracks ? estimate.deviceTracks : 0);
  const deviceTrackCount = options.deviceTracks ? getDeviceTracks(sessionTranscript, shots).length : 0;
  const trackCount = 1 + (deviceTrackCount >= 2 ? deviceTrackCount : 0);
  const cache = await readCache(options.cacheFolder);
  const missingTrackCount = Math.max(0, trackCount - cache.audioTrackCount);
  return [
    { folder: outFolder, bytes: videoBytes * ESTIMATE_MARGIN_FACTOR, forWhat: "montageVideo" },
    { folder: options.cacheFolder ?? tmpdir(), bytes: videoBytes - cache.bytes, forWhat: "workFolder" },
    {
      folder: tmpdir(),
      bytes: missingTrackCount * (sessionTranscript.plan.durationMs / 1000) * PCM_BYTES_PER_SECOND,
      forWhat: "workFolder",
    },
  ];
}

/** What the files besides montage video and copies need, always. */
export function getOtherFilesSpaceNeed(outFolder: string): SpaceNeed {
  return { folder: outFolder, bytes: OTHER_FILES_BYTES, forWhat: null };
}

/** Drive and free space of a folder, or of the nearest existing one above it; null if the system does not tell. */
async function readDriveSpace(folder: string): Promise<DriveSpace | null> {
  let probe = resolve(folder);
  while (!existsSync(probe) && dirname(probe) !== probe) probe = dirname(probe);
  try {
    const [stats, fileSystem] = await Promise.all([stat(probe), statfs(probe)]);
    // Some network drives report neither size nor free space; then only writing shows whether it fits.
    if (!fileSystem.blocks) return null;
    return { driveId: String(stats.dev), freeBytes: fileSystem.bavail * fileSystem.bsize };
  } catch {
    return null;
  }
}

/** Sizes of the files in the video cache, and how many audio tracks are among them. */
async function readCache(cacheFolder: string | undefined): Promise<{ bytes: number; audioTrackCount: number }> {
  if (!cacheFolder || !existsSync(cacheFolder)) return { bytes: 0, audioTrackCount: 0 };
  const fileNames = await readdir(cacheFolder);
  const sizes = await Promise.all(
    fileNames.map(async (fileName) => (await stat(join(cacheFolder, fileName)).catch(() => null))?.size ?? 0),
  );
  return {
    bytes: sizes.reduce((byteSum, size) => byteSum + size, 0),
    audioTrackCount: fileNames.filter((fileName) => fileName.startsWith("audio-")).length,
  };
}
