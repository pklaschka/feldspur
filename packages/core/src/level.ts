/**
 * Loudness matching: field recordings differ a lot in loudness (lavalier mic right at the mouth,
 * camera three metres away). Every audio and video source gets a gain so that speech is
 * about equally loud in all of them, and on request a compressor that brings quiet passages closer to loud ones.
 *
 * Applies when listening in the app (Web Audio) and in the montage video (FFmpeg) with the same values.
 * The original files stay unchanged. Without Node, so the UI can use it directly.
 *
 * Who uses it: the audio analysis measures the speech level (`packages/media/src/analyze.ts`), the UI listens with it
 * (`apps/desktop/src/renderer/level.ts`), the montage builds the FFmpeg filters from it
 * (`packages/media/src/audio.ts`). The setting per source is in `Source.levelMode`, `levelGainDb` and `levelCompress`
 * (`packages/core/src/model.ts`).
 */

/** Speech level that “automatisch” (automatic) matches to (dBFS, mean over the loud passages). */
export const LEVEL_TARGET_DB = -20;
/** Limits of the automatic gain: do not pull very quiet recordings up into the noise. */
export const LEVEL_MAX_BOOST_DB = 30;
/** Counterpart: lower very loud recordings by at most this much. */
export const LEVEL_MAX_CUT_DB = -20;
/** Limits for “von Hand” (by hand). */
export const LEVEL_MANUAL_RANGE_DB = [-30, 40] as const;

/**
 * Compressor “leise Stellen anheben” (raise quiet passages). Values chosen the same for Web Audio
 * (DynamicsCompressorNode) and FFmpeg
 * (acompressor). Above the threshold the level is attenuated at a ratio of 1:ratio, the
 * makeup gain then raises everything again: quiet speakers move closer to loud ones.
 *
 * The makeup gain follows the formula Web Audio has built in (specification:
 * (1 / gain at 0 dBFS)^0.6). FFmpeg gets it explicitly so both sound the same.
 */
export const COMPRESSOR = {
  thresholdDb: -32,
  ratio: 4,
  kneeDb: 8,
  attackMs: 5,
  releaseMs: 250,
  /** 0.6 · |threshold| · (1 − 1/ratio), as Web Audio applies it itself. */
  makeupDb: Math.round(0.6 * 32 * (1 - 1 / 4) * 10) / 10,
} as const;
/** Limiter at the end, so amplified peaks do not clip. */
export const LIMIT_DB = -1;

/** “auto” = match to the common speech level, “manual” = by hand, “off” = audio unchanged. */
export type LevelMode = "auto" | "manual" | "off";

/** Loudness setting of a source; the same three fields as on `Source`. */
export interface LevelSetting {
  levelMode: LevelMode;
  /** Only for “manual”. */
  levelGainDb: number;
  levelCompress: boolean;
}

/**
 * Speech level from the envelope (dBFS per 10 ms): based on EBU R 128 with two thresholds. First
 * silence and noise drop out (below −60 dBFS), then everything more than 15 dB below the mean of the
 * rest. The mean power that remains is the level at which people spoke. Long
 * pauses therefore barely change it. null if nothing is audible.
 */
export function getSpeechLevelDb(db: ArrayLike<number>): number | null {
  const absGate = -60;
  // The power (10^(dB/10)) is averaged, not the dB value.
  let sum = 0;
  let count = 0;
  for (let i = 0; i < db.length; i++) {
    const levelDb = db[i]!;
    if (levelDb > absGate) {
      sum += 10 ** (levelDb / 10);
      count++;
    }
  }
  if (!count) return null;
  const relGate = 10 * Math.log10(sum / count) - 15;
  let sum2 = 0;
  let quietCount = 0;
  for (let i = 0; i < db.length; i++) {
    const levelDb = db[i]!;
    if (levelDb > absGate && levelDb > relGate) {
      sum2 += 10 ** (levelDb / 10);
      quietCount++;
    }
  }
  return Math.round(10 * Math.log10(sum2 / quietCount) * 10) / 10;
}

/** Gain in dB that applies to a source. measuredDb = speech level, null = not measured yet. */
export function getEffectiveGainDb(level: LevelSetting, measuredDb: number | null): number {
  if (level.levelMode === "off") return 0;
  if (level.levelMode === "manual") {
    const [minDb, maxDb] = LEVEL_MANUAL_RANGE_DB;
    return Math.min(maxDb, Math.max(minDb, level.levelGainDb));
  }
  // Automatic, but not measured yet: change nothing until the analysis has run.
  if (measuredDb === null) return 0;
  const gainDb = LEVEL_TARGET_DB - measuredDb;
  return Math.round(Math.min(LEVEL_MAX_BOOST_DB, Math.max(LEVEL_MAX_CUT_DB, gainDb)) * 10) / 10;
}

/** Whether processing happens at all (otherwise pass the audio through unchanged). */
export function isLevelActive(level: LevelSetting, gainDb: number): boolean {
  return level.levelMode !== "off" && (gainDb !== 0 || level.levelCompress);
}

/** dB → factor for the amplitude (+6 dB ≈ double). */
export const toGain = (db: number) => 10 ** (db / 20);
