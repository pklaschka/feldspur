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
 * Context: “Einsammeln” (collect) step, after reading the individual files (`packages/media/src/evidence.ts`). The only
 * entry point is `refineClipTimes`; `packages/media/src/import.ts` calls it when applying the import plan
 * (`applyImport`) and on “Zeitbelege neu lesen” (re-read time evidence, `applyReread`). The rest is exported for tests.
 */
import type { StampMeaning } from "@feldspur/core/model";
import { toMilliseconds } from "@feldspur/core/time";
import type { MediaProbe } from "./probe.ts";
import type { EvidenceDraft } from "./evidence.ts";
import type { ImportCandidate } from "./import.ts";

const QUARTER_HOUR = toMilliseconds({ minutes: 15 });
const DAY = toMilliseconds({ hours: 24 });
/** The widest gap between time zones: an offset beyond it is no time zone. */
const MAX_ZONE_OFFSET_MS = toMilliseconds({ hours: 14 });
/**
 * This far creation_time may deviate from the end according to the file name: phones write the date only after saving.
 */
const END_TOLERANCE_MS = 10_000;
/**
 * Shorter clips do not allow the generous test: start and end lie too close together. For them the narrow test applies
 * ({@link SHORT_START_TOLERANCE_MS}) if file name and stamp both carry UTC (issue #151).
 */
const MIN_DECIDING_MS = 2 * END_TOLERANCE_MS;
/**
 * Narrow test for short clips: a device that writes the start hits the name up to the rounding of the seconds. A device
 * that writes the end lies at the end or up to {@link END_TOLERANCE_MS} after it, never clearly before.
 */
const SHORT_START_TOLERANCE_MS = 1_500;
/** Overlap that counts as real (rounding of the seconds of two stamps not counted). */
const OVERLAP_MS = 2_000;
/** creation_time as end: exact to the second, plus up to a few seconds until the file was closed. */
export const END_STAMP_UNCERTAINTY_MS = 3_000;

/** The evidence from the general creation_time, as long as it is still read as the start of recording. */
const isCreationTime = (e: EvidenceDraft) =>
  e.kind === "metadata" && e.raw.startsWith("creation_time=") && e.atMediaMs === 0;

/** Distance to the nearest multiple of a quarter hour (time zones), at most 14 hours; otherwise Infinity. */
function gridResidual(x: number, grid: boolean): number {
  if (!grid) return Math.abs(x);
  if (Math.abs(x) > MAX_ZONE_OFFSET_MS + END_TOLERANCE_MS) return Infinity;
  const r = ((x % QUARTER_HOUR) + QUARTER_HOUR) % QUARTER_HOUR;
  return Math.min(r, QUARTER_HOUR - r);
}

/**
 * Does creation_time match the start or the end according to the file name? If only one of the two carries UTC, a time
 * zone may lie in between: then the distance counts up to whole quarter hours.
 */
export function creationTimeMeans(c: Pick<ImportCandidate, "evidence" | "durationMs">): "start" | "end" | null {
  const ct = c.evidence.find(isCreationTime);
  const name = c.evidence.find((e) => e.kind === "filename");
  const durationMs = c.durationMs;
  if (!ct || !name || !durationMs || name.uncertaintyMs > 1_000) return null;
  const bothUtc = ct.utcMs != null && name.utcMs != null;
  const d = bothUtc ? ct.utcMs! - name.utcMs! : ct.localMs - name.localMs;
  if (durationMs < MIN_DECIDING_MS) {
    // Short: only without a time zone in between, then with narrow, one-sided windows (Pixel writes up to 3 s after the
    // end).
    if (!bothUtc) return null;
    const startFit = Math.abs(d) <= SHORT_START_TOLERANCE_MS;
    const endFit = d - durationMs >= -SHORT_START_TOLERANCE_MS && d - durationMs <= END_TOLERANCE_MS;
    if (endFit && !startFit) return "end";
    if (startFit && !endFit) return "start";
    return null;
  }
  const startFit = gridResidual(d, !bothUtc) <= END_TOLERANCE_MS;
  const endFit = gridResidual(d - durationMs, !bothUtc) <= END_TOLERANCE_MS;
  if (endFit && !startFit) return "end";
  if (startFit && !endFit) return "start";
  return null;
}

/** Would the clips overlap if their stamps applied at `atStart` (start) or at the end? */
function overlaps(clips: { at: number; dur: number }[], atStart: boolean): number {
  const spans = clips
    .map((c) => (atStart ? { from: c.at, to: c.at + c.dur } : { from: c.at - c.dur, to: c.at }))
    .toSorted((a, b) => a.from - b.from);
  let n = 0;
  for (let i = 1; i < spans.length; i++) if (spans[i]!.from < spans[i - 1]!.to - OVERLAP_MS) n++;
  return n;
}

/** Does a device write creation_time as the end? File names decide by majority, otherwise the overlap test. */
export function deviceWritesEnd(candidates: Pick<ImportCandidate, "evidence" | "durationMs">[]): boolean {
  let end = 0;
  let start = 0;
  for (const c of candidates) {
    const v = creationTimeMeans(c);
    if (v === "end") end++;
    else if (v === "start") start++;
  }
  if (end !== start) return end > start;
  const clips = candidates.flatMap((c) => {
    const ct = c.evidence.find(isCreationTime);
    return ct && c.durationMs ? [{ at: ct.localMs, dur: c.durationMs }] : [];
  });
  return clips.length >= 2 && overlaps(clips, true) > 0 && overlaps(clips, false) === 0;
}

/**
 * Attach the same stamp to the end of recording: the time of day stays, it now applies to the last position of the
 * file.
 */
function asEnd(e: EvidenceDraft, durationMs: number): EvidenceDraft {
  return {
    ...e,
    atMediaMs: durationMs,
    uncertaintyMs: END_STAMP_UNCERTAINTY_MS,
    detail: "Metadaten (Aufnahmeende: das Gerät schreibt das Datum beim Abschließen der Datei)",
  };
}

/**
 * "10:34:39:08" (also "." before the frames) → frames since midnight. Drop-frame timecode (written with ";") is not
 * supported and yields null.
 */
export function timecodeFrames(tc: string, nominalFps: number): number | null {
  const match = /^(\d{2}):(\d{2}):(\d{2})[:.](\d{2})$/.exec(tc.trim());
  if (!match) return null;
  const [h, mi, s, f] = match.slice(1).map(Number) as [number, number, number, number];
  if (h > 23 || mi > 59 || s > 59 || f >= nominalFps) return null;
  return ((h * 60 + mi) * 60 + s) * nominalFps + f;
}

/** A clip with camera timecode and a clock evidence it can be compared against. */
interface TimedClip {
  /** Position in the list of the device's clips. */
  index: number;
  /** Clock evidence at the start of the file (camera clock, to the second). */
  base: EvidenceDraft;
  /** Timecode as written in the file. */
  tc: string;
  /** Timecode of the first frame as true time since the timecode's midnight, in ms. */
  tcMs: number;
  /** Duration of one frame in ms. */
  frameMs: number;
  /** Frame rate as a fraction (“30000/1001”), only for the evidence's raw text. */
  fps: string;
}

function timedClip(c: ImportCandidate, index: number): TimedClip | null {
  const probe = c.metadata.media as MediaProbe | undefined;
  const tc = probe?.tags["timecode"];
  const rate = probe?.frameRate;
  // The most precise clock evidence at the start of the file: Apple, camera XML or creation_time.
  const base = c.evidence.find((e) => e.kind === "metadata" && e.atMediaMs === 0);
  if (!tc || !rate || !base) return null;
  const nominal = Math.round(rate.num / rate.den);
  const frames = timecodeFrames(tc, nominal);
  if (frames === null) return null;
  // At 29.97 and 23.976 the timecode counts frames, not seconds: true time = frames / true frame rate.
  const tcMs = (frames * rate.den * 1000) / rate.num;
  return { index, base, tc, tcMs, frameMs: (rate.den * 1000) / rate.num, fps: `${rate.num}/${rate.den}` };
}

/**
 * This far the distances clock − timecode of two clips may differ for them to count as one free-running timecode: 1 s
 * from truncating the clock to whole seconds, plus some leeway because the camera does not read its clock at exactly
 * the same moment as the first frame (measured on a Panasonic HC-X1500: a good 1.1 s).
 */
const TC_SPREAD_MS = 1_500;

/** Distance clock − timecode, around the timecode's midnight, relative to the first clip. */
function residuals(clips: { plainDateTimeMs: number; tcMs: number }[]): number[] {
  if (!clips.length) return [];
  const first = clips[0]!.plainDateTimeMs - clips[0]!.tcMs;
  return clips.map((c) => {
    let r = c.plainDateTimeMs - c.tcMs;
    while (r - first > DAY / 2) r -= DAY;
    while (first - r > DAY / 2) r += DAY;
    return r;
  });
}

/**
 * Distance camera clock − timecode from several clips. The clock presumably truncates to whole seconds: each clip then
 * says “the distance lies in [r, r + 1 s)”. The intersection of all clips gets narrower with every clip. If the clips
 * scatter a bit more, the middle applies, with the excess as uncertainty. If they do not fit together at all (timecode
 * runs only during recording or was reset), there is no result.
 */
export function timecodeOffset(
  clips: { plainDateTimeMs: number; tcMs: number; frameMs: number }[],
): { offsetMs: number; uncertaintyMs: number } | null {
  if (clips.length < 2) return null;
  const rs = residuals(clips);
  const frameMs = Math.max(...clips.map((c) => c.frameMs));
  const lo = Math.max(...rs);
  const hi = Math.min(...rs) + 1000;
  if (lo - hi > TC_SPREAD_MS - 1000) return null;
  const half = Math.round(Math.abs(hi - lo) / 2);
  return {
    offsetMs: (lo + hi) / 2,
    // Intersection: half width. Exceeded: the scatter beyond the truncation.
    uncertaintyMs: Math.max(hi >= lo ? half : 2 * half, Math.round(frameMs / 2)),
  };
}

/**
 * Split clips into groups with the same distance clock − timecode: if the timecode was reset in between, each section
 * forms a group of its own. Single clips without partner are left over. Returns positions in `clips`.
 */
export function timecodeGroups(clips: { plainDateTimeMs: number; tcMs: number }[]): number[][] {
  const rs = residuals(clips);
  let left = rs.map((r, i) => ({ r, i })).toSorted((a, b) => a.r - b.r);
  const groups: number[][] = [];
  for (;;) {
    let best: typeof left = [];
    for (let a = 0, b = 0; a < left.length; a++) {
      while (b < left.length && left[b]!.r - left[a]!.r <= TC_SPREAD_MS) b++;
      if (b - a > best.length) best = left.slice(a, b);
    }
    if (best.length < 2) return groups;
    groups.push(best.map((x) => x.i).toSorted((x, y) => x - y));
    const taken = new Set(best);
    left = left.filter((x) => !taken.has(x));
  }
}

const pad = (n: number) => String(n).padStart(2, "0");
/**
 * Distance clock − timecode relative to the day (−12 h to +12 h): the clock is a point in time, the timecode time since
 * midnight.
 */
export const formatOffset = (offsetMs: number) => {
  const ms = ((((offsetMs + DAY / 2) % DAY) + DAY) % DAY) - DAY / 2;
  const sign = ms < 0 ? "−" : "+";
  const tenths = Math.round(Math.abs(ms) / 100);
  const h = Math.floor(tenths / 36_000);
  const m = Math.floor((tenths % 36_000) / 600);
  return `${sign}${h}:${pad(m)}:${((tenths % 600) / 10).toFixed(1).padStart(4, "0")}`;
};

/** Evidence from the camera timecode for all clips of a device whose timecode runs freely. */
function timecodeEvidence(candidates: ImportCandidate[]): Map<number, EvidenceDraft> {
  const all = candidates.flatMap((c, i) => timedClip(c, i) ?? []);
  const timed = all.map((c) => ({ plainDateTimeMs: c.base.localMs, tcMs: c.tcMs, frameMs: c.frameMs }));
  const out = new Map<number, EvidenceDraft>();
  for (const group of timecodeGroups(timed)) {
    const off = timecodeOffset(group.map((g) => timed[g]!));
    if (off) for (const g of group) out.set(all[g]!.index, timecodeDraft(all[g]!, off, group.length));
  }
  return out;
}

function timecodeDraft(c: TimedClip, off: { offsetMs: number; uncertaintyMs: number }, n: number): EvidenceDraft {
  const localMs = Math.round(c.tcMs + off.offsetMs);
  return {
    kind: "metadata",
    clock: "device",
    atMediaMs: 0,
    localMs,
    utcMs: c.base.utcMs != null ? localMs + (c.base.utcMs - c.base.localMs) : null,
    uncertaintyMs: off.uncertaintyMs,
    detail: `Kamera-Timecode ${c.tc} (bildgenau; Abstand zur Kamerauhr aus ${n} Clips)`,
    raw: `timecode=${c.tc} fps=${c.fps} uhr−timecode=${formatOffset(off.offsetMs)}`,
  };
}

/**
 * Sharpen the time evidence of all clips per device: read creation_time as the end of recording where the device writes
 * it that way, and add frame-exact evidence from the camera timecode. Other files stay unchanged.
 *
 * @param stampMeaningOf What the creation time of a device's recordings means, by device key, where someone has settled it
 *   (`Device.stampMeaning`); “auto” leaves it to file names and overlaps (`deviceWritesEnd`).
 */
export function refineClipTimes(
  candidates: ImportCandidate[],
  stampMeaningOf: (deviceKey: string) => StampMeaning = () => "auto",
): ImportCandidate[] {
  const byDevice = new Map<string, number[]>();
  candidates.forEach((c, i) => {
    if (c.kind !== "video" && c.kind !== "audio") return;
    byDevice.set(c.deviceKey, [...(byDevice.get(c.deviceKey) ?? []), i]);
  });
  const out = [...candidates];
  for (const [deviceKey, candidateIndexes] of byDevice) {
    const group = candidateIndexes.map((i) => candidates[i]!);
    const settled = stampMeaningOf(deviceKey);
    if (settled === "end" || (settled === "auto" && deviceWritesEnd(group))) {
      for (const i of candidateIndexes) {
        const c = out[i]!;
        const durationMs = c.durationMs;
        if (!durationMs) continue;
        out[i] = { ...c, evidence: c.evidence.map((e) => (isCreationTime(e) ? asEnd(e, durationMs) : e)) };
      }
    }
    // Compute after reinterpreting as the end: the timecode relies only on clock evidence at the start of the file.
    // The keys of `tc` are positions in `candidateIndexes`. The timecode evidence goes first in the list.
    const tc = timecodeEvidence(candidateIndexes.map((i) => out[i]!));
    tc.forEach((timecode, j) => {
      const i = candidateIndexes[j]!;
      out[i] = { ...out[i]!, evidence: [timecode, ...out[i]!.evidence] };
    });
  }
  return out;
}
