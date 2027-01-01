/**
 * Look at a device's time evidence together (pure, without I/O).
 *
 * Some things cannot be decided from a single file, but can from all clips of a device:
 *
 * 1. Start or end? MP4 does not say whether `creation_time` means the start of recording or the moment the file
 *    was closed. Many Android phones (such as Google Pixel) write the end. This shows when the
 *    file name carries the start (name + length ≈ creation_time), and by the fact that clips of a device would
 *    otherwise overlap, which is physically impossible.
 * 2. Camera timecode: if a camera's timecode runs freely (free run), its distance to the camera clock is the same for
 *    all
 *    clips. The clock is only exact to the second, the timecode exact to the frame. Several clips yield the distance to
 *    fractions of a second and thus the position of every clip.
 *
 * Context: “Einsammeln” (collect) step, after reading the individual files (`packages/media/src/import/evidence.ts`). The only
 * entry point is `refineClipTimes`; `packages/media/src/import/import.ts` calls it when applying the import plan
 * (`applyImport`) and on “Zeitbelege neu lesen” (re-read time evidence, `applyReread`). The rest is exported for tests.
 */
import type { StampMeaning } from "@feldspur/core/model";
import { toMilliseconds, type PlainDateTimeMs } from "@feldspur/core/time";
import type { MediaProbe } from "./probe.ts";
import type { EvidenceDraft } from "./evidence.ts";
import type { ImportCandidate } from "./import.ts";

/** A clip with camera timecode and a clock evidence it can be compared against. */
interface TimedClip {
  /** Position in the list of the device's clips. */
  index: number;
  /** Clock evidence at the start of the file (camera clock, to the second). */
  base: EvidenceDraft;
  /** Timecode as written in the file. */
  timecode: string;
  /** Timecode of the first frame as true time since the timecode's midnight, in ms. */
  timecodeFromDayStartMs: number;
  /** Duration of one frame in ms. */
  frameMs: number;
  /** Frame rate as a fraction (“30000/1001”), only for the evidence's raw text. */
  fps: string;
}

const QUARTER_HOUR = toMilliseconds({ minutes: 15 });
const DAY = toMilliseconds({ hours: 24 });
/** The widest gap between time zones: an offset beyond it is no time zone. */
const MAX_ZONE_OFFSET_MS = toMilliseconds({ hours: 14 });
/**
 * This far creation_time may deviate from the end according to the file name: phones write the date only after saving.
 */
const END_TOLERANCE_MS = toMilliseconds({ seconds: 10 });
/**
 * Shorter clips do not allow the generous test: start and end are too close together. For them the narrow test applies
 * ({@link SHORT_START_TOLERANCE_MS}) if file name and stamp both carry UTC (issue #151).
 */
const MIN_DECIDING_MS = 2 * END_TOLERANCE_MS;
/**
 * Narrow test for short clips: a device that writes the start hits the name up to the rounding of the seconds. If a
 * device writes the end, its stamp falls at the end or up to {@link END_TOLERANCE_MS} after it, never clearly before.
 */
const SHORT_START_TOLERANCE_MS = toMilliseconds({ seconds: 1, milliseconds: 500 });
/** A name exact to the second or better. */
const EXACT_NAME_UNCERTAINTY_MS = toMilliseconds({ seconds: 1 });
/** Overlap that counts as real (rounding of the seconds of two stamps not counted). */
const OVERLAP_MS = toMilliseconds({ seconds: 2 });
/** creation_time as end: exact to the second, plus up to a few seconds until the file was closed. */
export const END_STAMP_UNCERTAINTY_MS = toMilliseconds({ seconds: 3 });

/**
 * This far the distances clock − timecode of two clips may differ for them to count as one free-running timecode: 1 s
 * from truncating the clock to whole seconds, plus some leeway because the camera does not read its clock at exactly
 * the same moment as the first frame (measured on a Panasonic HC-X1500: a good 1.1 s).
 */
const TC_SPREAD_MS = toMilliseconds({ seconds: 1, milliseconds: 500 });

/**
 * Sharpen the time evidence of all clips per device: read creation_time as the end of recording where the device writes
 * it that way, and add frame-exact evidence from the camera timecode. Other files stay unchanged.
 *
 * @param stampMeaningOf What the creation time of a device's recordings means, by device key, where someone has settled
 *   it (`Device.stampMeaning`); “auto” leaves it to file names and overlaps (`isStampAtEndForDevice`).
 */
export function refineClipTimes(
  candidates: ImportCandidate[],
  stampMeaningOf: (deviceKey: string) => StampMeaning = () => "auto",
): ImportCandidate[] {
  const byDevice = new Map<string, number[]>();
  candidates.forEach((candidate, index) => {
    if (candidate.sourceKind !== "video" && candidate.sourceKind !== "audio") return;
    byDevice.set(candidate.deviceKey, [...(byDevice.get(candidate.deviceKey) ?? []), index]);
  });
  const out = [...candidates];
  for (const [deviceKey, candidateIndices] of byDevice) {
    const group = candidateIndices.map((candidateIndex) => candidates[candidateIndex]!);
    const settled = stampMeaningOf(deviceKey);
    if (settled === "end" || (settled === "auto" && isStampAtEndForDevice(group))) {
      for (const candidateIndex of candidateIndices) {
        const candidate = out[candidateIndex]!;
        const durationMs = candidate.durationMs;
        if (!durationMs) continue;
        out[candidateIndex] = {
          ...candidate,
          evidence: candidate.evidence.map((evidence) =>
            isCreationTime(evidence) ? toEndEvidence(evidence, durationMs) : evidence,
          ),
        };
      }
    }
    // Compute after reinterpreting as the end: the timecode relies only on clock evidence at the start of the file. The
    // keys of `timecodeEvidenceByPosition` are positions in `candidateIndices`. The timecode evidence goes first in the
    // list.
    const timecodeEvidenceByPosition = getTimecodeEvidence(
      candidateIndices.map((candidateIndex) => out[candidateIndex]!),
    );
    timecodeEvidenceByPosition.forEach((timecode, position) => {
      const candidateIndex = candidateIndices[position]!;
      out[candidateIndex] = { ...out[candidateIndex]!, evidence: [timecode, ...out[candidateIndex]!.evidence] };
    });
  }
  return out;
}

/**
 * Does creation_time match the start or the end according to the file name? If only one of the two carries UTC, the two
 * may differ by a time zone: then whole quarter hours in the distance are ignored. A name exact to the minute decides
 * as well if only one of the two is near that minute (“21. Sept. um 11-42” and 11:43:54 after a recording of a minute).
 */
export function detectCreationTimeMeaning(
  candidate: Pick<ImportCandidate, "evidence" | "durationMs">,
): "start" | "end" | null {
  const creationTime = candidate.evidence.find(isCreationTime);
  const name = candidate.evidence.find((evidence) => evidence.evidenceKind === "filename");
  const durationMs = candidate.durationMs;
  if (!creationTime || !name || !durationMs) return null;
  // How far the start can be from the middle of the time the name gives, going by the name alone.
  const nameToleranceMs = name.uncertaintyMs > EXACT_NAME_UNCERTAINTY_MS ? name.uncertaintyMs : 0;
  const bothHaveEpochMs = creationTime.epochMs != null && name.epochMs != null;
  const creationTimeMinusNameTimeMs = bothHaveEpochMs
    ? creationTime.epochMs! - name.epochMs!
    : creationTime.plainDateTimeMs - name.plainDateTimeMs;
  if (durationMs < MIN_DECIDING_MS) {
    // Short: only without a time zone in between, then with narrow, one-sided windows (Pixel writes up to 3 s after the
    // end).
    if (!bothHaveEpochMs || nameToleranceMs) return null;
    const startFit = Math.abs(creationTimeMinusNameTimeMs) <= SHORT_START_TOLERANCE_MS;
    const endFit =
      creationTimeMinusNameTimeMs - durationMs >= -SHORT_START_TOLERANCE_MS &&
      creationTimeMinusNameTimeMs - durationMs <= END_TOLERANCE_MS;
    if (endFit && !startFit) return "end";
    if (startFit && !endFit) return "start";
    return null;
  }
  const toleranceMs = nameToleranceMs + END_TOLERANCE_MS;
  const startFit = getGridResidual(creationTimeMinusNameTimeMs, !bothHaveEpochMs) <= toleranceMs;
  const endFit = getGridResidual(creationTimeMinusNameTimeMs - durationMs, !bothHaveEpochMs) <= toleranceMs;
  if (endFit && !startFit) return "end";
  if (startFit && !endFit) return "start";
  return null;
}

/** Does a device write creation_time as the end? File names decide by majority, otherwise the overlap test. */
export function isStampAtEndForDevice(candidates: Pick<ImportCandidate, "evidence" | "durationMs">[]): boolean {
  let endCount = 0;
  let startCount = 0;
  for (const candidate of candidates) {
    const meaning = detectCreationTimeMeaning(candidate);
    if (meaning === "end") endCount++;
    else if (meaning === "start") startCount++;
  }
  if (endCount !== startCount) return endCount > startCount;
  const clips = candidates.flatMap((candidate) => {
    const creationTime = candidate.evidence.find(isCreationTime);
    return creationTime && candidate.durationMs
      ? [{ stampPlainDateTimeMs: creationTime.plainDateTimeMs, durationMs: candidate.durationMs }]
      : [];
  });
  return clips.length >= 2 && countOverlaps(clips, true) > 0 && countOverlaps(clips, false) === 0;
}

/**
 * "10:34:39:08" (also "." before the frames) → frames since midnight. Drop-frame timecode (written with ";") is not
 * supported and yields null.
 */
export function parseTimecodeFrames(timecode: string, nominalFps: number): number | null {
  const match = /^(\d{2}):(\d{2}):(\d{2})[:.](\d{2})$/.exec(timecode.trim());
  if (!match) return null;
  const [hours, minutes, seconds, frames] = match.slice(1).map(Number) as [number, number, number, number];
  if (hours > 23 || minutes > 59 || seconds > 59 || frames >= nominalFps) return null;
  return ((hours * 60 + minutes) * 60 + seconds) * nominalFps + frames;
}

/**
 * Distance camera clock − timecode from several clips. The clock presumably truncates to whole seconds: each clip then
 * says “the distance lies in [r, r + 1 s)”. The intersection of all clips gets narrower with every clip. If the clips
 * scatter a bit more, the middle applies, with the excess as uncertainty. If they do not fit together at all (timecode
 * runs only during recording or was reset), there is no result.
 */
export function findTimecodeOffset(
  clips: { plainDateTimeMs: PlainDateTimeMs; timecodeFromDayStartMs: number; frameMs: number }[],
): { offsetMs: number; uncertaintyMs: number } | null {
  if (clips.length < 2) return null;
  const residualList = getResiduals(clips);
  const frameMs = Math.max(...clips.map((clip) => clip.frameMs));
  const latestStart = Math.max(...residualList);
  const earliestEnd = Math.min(...residualList) + 1000;
  if (latestStart - earliestEnd > TC_SPREAD_MS - 1000) return null;
  const half = Math.round(Math.abs(earliestEnd - latestStart) / 2);
  return {
    offsetMs: (latestStart + earliestEnd) / 2,
    // Intersection: half width. Exceeded: the scatter beyond the truncation.
    uncertaintyMs: Math.max(earliestEnd >= latestStart ? half : 2 * half, Math.round(frameMs / 2)),
  };
}

/**
 * Split clips into groups with the same distance clock − timecode: if the timecode was reset in between, each section
 * forms a group of its own. Single clips without partner are left over. Returns positions in `clips`.
 */
export function groupByTimecode(
  clips: { plainDateTimeMs: PlainDateTimeMs; timecodeFromDayStartMs: number }[],
): number[][] {
  const residualList = getResiduals(clips);
  let left = residualList.map((residual, index) => ({ residual, index })).toSorted((a, b) => a.residual - b.residual);
  const groups: number[][] = [];
  for (;;) {
    let best: typeof left = [];
    for (let first = 0, end = 0; first < left.length; first++) {
      while (end < left.length && left[end]!.residual - left[first]!.residual <= TC_SPREAD_MS) end++;
      if (end - first > best.length) best = left.slice(first, end);
    }
    if (best.length < 2) return groups;
    groups.push(best.map((entry) => entry.index).toSorted((a, b) => a - b));
    const taken = new Set(best);
    left = left.filter((entry) => !taken.has(entry));
  }
}

/**
 * Distance clock − timecode relative to the day (−12 h to +12 h): the clock is a point in time, the timecode time since
 * midnight.
 */
export function formatOffset(offsetMs: number) {
  const offsetWithinDayMs = ((((offsetMs + DAY / 2) % DAY) + DAY) % DAY) - DAY / 2;
  const sign = offsetWithinDayMs < 0 ? "−" : "+";
  const tenths = Math.round(Math.abs(offsetWithinDayMs) / 100);
  const hours = Math.floor(tenths / 36_000);
  const minutes = Math.floor((tenths % 36_000) / 600);
  return `${sign}${hours}:${pad(minutes)}:${((tenths % 600) / 10).toFixed(1).padStart(4, "0")}`;
}

/** The evidence from the general creation_time, as long as it is still read as the start of recording. */
function isCreationTime(evidence: EvidenceDraft) {
  return evidence.evidenceKind === "metadata" && evidence.raw.startsWith("creation_time=") && evidence.atMediaMs === 0;
}

/** Distance to the nearest multiple of a quarter hour (time zones), at most 14 hours; otherwise Infinity. */
function getGridResidual(offsetMs: number, grid: boolean): number {
  if (!grid) return Math.abs(offsetMs);
  if (Math.abs(offsetMs) > MAX_ZONE_OFFSET_MS + END_TOLERANCE_MS) return Infinity;
  const remainder = ((offsetMs % QUARTER_HOUR) + QUARTER_HOUR) % QUARTER_HOUR;
  return Math.min(remainder, QUARTER_HOUR - remainder);
}

/** How many clips would overlap if their stamps applied at the start (`atStart`) or at the end? */
function countOverlaps(
  clips: { stampPlainDateTimeMs: PlainDateTimeMs; durationMs: number }[],
  atStart: boolean,
): number {
  const clipRanges = clips
    .map((clip) =>
      atStart
        ? { from: clip.stampPlainDateTimeMs, to: clip.stampPlainDateTimeMs + clip.durationMs }
        : { from: clip.stampPlainDateTimeMs - clip.durationMs, to: clip.stampPlainDateTimeMs },
    )
    .toSorted((a, b) => a.from - b.from);
  let overlapCount = 0;
  for (let index = 1; index < clipRanges.length; index++)
    if (clipRanges[index]!.from < clipRanges[index - 1]!.to - OVERLAP_MS) overlapCount++;
  return overlapCount;
}

/**
 * Attach the same stamp to the end of recording: the time of day stays, it now applies to the last position of the
 * file.
 */
function toEndEvidence(evidence: EvidenceDraft, durationMs: number): EvidenceDraft {
  return {
    ...evidence,
    atMediaMs: durationMs,
    uncertaintyMs: END_STAMP_UNCERTAINTY_MS,
    detail: "Metadaten (Aufnahmeende: das Gerät schreibt das Datum beim Abschließen der Datei)",
  };
}

/** Distance clock − timecode, around the timecode's midnight, relative to the first clip. */
function getResiduals(clips: { plainDateTimeMs: PlainDateTimeMs; timecodeFromDayStartMs: number }[]): number[] {
  if (!clips.length) return [];
  const first = clips[0]!.plainDateTimeMs - clips[0]!.timecodeFromDayStartMs;
  return clips.map((clip) => {
    let residual = clip.plainDateTimeMs - clip.timecodeFromDayStartMs;
    while (residual - first > DAY / 2) residual -= DAY;
    while (first - residual > DAY / 2) residual += DAY;
    return residual;
  });
}

function pad(value: number) {
  return String(value).padStart(2, "0");
}

/** Evidence from the camera timecode for all clips of a device whose timecode runs freely. */
function getTimecodeEvidence(candidates: ImportCandidate[]): Map<number, EvidenceDraft> {
  const all = candidates.flatMap((candidate, index) => toTimedClip(candidate, index) ?? []);
  const timed = all.map((timedClip) => ({
    plainDateTimeMs: timedClip.base.plainDateTimeMs,
    timecodeFromDayStartMs: timedClip.timecodeFromDayStartMs,
    frameMs: timedClip.frameMs,
  }));
  const out = new Map<number, EvidenceDraft>();
  for (const group of groupByTimecode(timed)) {
    const offset = findTimecodeOffset(group.map((position) => timed[position]!));
    if (offset)
      for (const position of group)
        out.set(all[position]!.index, createTimecodeDraft(all[position]!, offset, group.length));
  }
  return out;
}

function toTimedClip(candidate: ImportCandidate, index: number): TimedClip | null {
  const probe = candidate.metadata.media as MediaProbe | undefined;
  const timecode = probe?.tags["timecode"];
  const rate = probe?.frameRate;
  // The most precise clock evidence at the start of the file: Apple, camera XML or creation_time.
  const base = candidate.evidence.find((evidence) => evidence.evidenceKind === "metadata" && evidence.atMediaMs === 0);
  if (!timecode || !rate || !base) return null;
  const nominal = Math.round(rate.num / rate.den);
  const frames = parseTimecodeFrames(timecode, nominal);
  if (frames === null) return null;
  // At 29.97 and 23.976 the timecode counts frames, not seconds: true time = frames / true frame rate.
  const timecodeFromDayStartMs = (frames * rate.den * 1000) / rate.num;
  return {
    index,
    base,
    timecode,
    timecodeFromDayStartMs,
    frameMs: (rate.den * 1000) / rate.num,
    fps: `${rate.num}/${rate.den}`,
  };
}

function createTimecodeDraft(
  clip: TimedClip,
  offset: { offsetMs: number; uncertaintyMs: number },
  clipCount: number,
): EvidenceDraft {
  const plainDateTimeMs = Math.round(clip.timecodeFromDayStartMs + offset.offsetMs);
  return {
    evidenceKind: "metadata",
    clock: "device",
    atMediaMs: 0,
    plainDateTimeMs,
    epochMs: clip.base.epochMs != null ? plainDateTimeMs + (clip.base.epochMs - clip.base.plainDateTimeMs) : null,
    uncertaintyMs: offset.uncertaintyMs,
    detail: `Kamera-Timecode ${clip.timecode} (bildgenau; Abstand zur Kamerauhr aus ${clipCount} Clips)`,
    raw: `timecode=${clip.timecode} fps=${clip.fps} uhr−timecode=${formatOffset(offset.offsetMs)}`,
  };
}
