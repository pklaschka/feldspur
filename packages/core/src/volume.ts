/**
 * Volume of a recording: field recordings differ a lot in loudness (lavalier mic right at the mouth,
 * camera three metres away). Every audio and video source gets a gain so that all of them sound
 * about equally loud, whether it is speech, music or animals, and on request a compressor that brings quiet passages closer to loud ones.
 *
 * Applies with the same values when listening in the app (Web Audio) and in the montage video (FFmpeg). The
 * original files stay unchanged. Without Node, so the UI can use it directly.
 *
 * Who uses it: the audio analysis measures the volume level (`packages/media/src/analyze.ts`), the montage builds the
 * FFmpeg filters from it (`packages/media/src/audio.ts`), the sidebar of a recording sets it
 * (`apps/desktop/src/renderer/rooms/timeline/VolumeControl.tsx`), and whatever lets a recording sound in the app
 * routes it through the same gain, compressor and limiter (`apps/desktop/src/renderer/platform/volumeRouting.ts`).
 * All of them ask `getAppliedVolume` what is done to the sound. The setting per source is saved in
 * `Source.volumeMode`, `volumeManualGainDb` and `volumeCompress` (`packages/core/src/model.ts`); `getVolumeSetting`
 * is the one place that reads it from there.
 */
import type { Source } from "./model.ts";

/** Volume level that “automatisch” (automatic) matches to (dBFS, mean over the loud passages). */
export const VOLUME_TARGET_DB = -20;
/** Limits of the automatic gain: do not pull very quiet recordings up into the noise. */
export const VOLUME_MAX_BOOST_DB = 30;
/** Counterpart: lower very loud recordings by at most this much. */
export const VOLUME_MAX_CUT_DB = -20;
/** Limits for “von Hand” (by hand). */
export const VOLUME_MANUAL_RANGE_DB = [-30, 40] as const;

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

/** “auto” = match to the common volume level, “manual” = by hand, “off” = audio unchanged. */
export type VolumeMode = "auto" | "manual" | "off";

/** How loud a source plays: the setting the person makes per recording. */
export interface VolumeSetting {
  mode: VolumeMode;
  /** The gain by hand, in dB. Only counts for “manual”, but is kept in the other modes. */
  manualGainDb: number;
  /** Whether the compressor raises quiet passages. */
  compress: boolean;
}

/** The volume setting of a source, from its three saved fields. */
export function getVolumeSetting(
  source: Pick<Source, "volumeMode" | "volumeManualGainDb" | "volumeCompress">,
): VolumeSetting {
  return { mode: source.volumeMode, manualGainDb: source.volumeManualGainDb, compress: source.volumeCompress };
}

/**
 * Volume level from the envelope (dBFS per 10 ms): based on EBU R 128 with two thresholds. First
 * silence and noise drop out (below −60 dBFS), then everything more than 15 dB below the mean of the
 * rest. The mean power that remains is the level of what is audible, speech or any other sound. Long
 * pauses therefore barely change it. null if nothing is audible.
 */
export function getVolumeLevelDb(db: ArrayLike<number>): number | null {
  const absGate = -60;
  // The power (10^(dB/10)) is averaged, not the dB value.
  let sum = 0;
  let count = 0;
  for (let index = 0; index < db.length; index++) {
    const levelDb = db[index]!;
    if (levelDb > absGate) {
      sum += 10 ** (levelDb / 10);
      count++;
    }
  }
  if (!count) return null;
  const relGate = 10 * Math.log10(sum / count) - 15;
  let sum2 = 0;
  let quietCount = 0;
  for (let index = 0; index < db.length; index++) {
    const levelDb = db[index]!;
    if (levelDb > absGate && levelDb > relGate) {
      sum2 += 10 ** (levelDb / 10);
      quietCount++;
    }
  }
  return Math.round(10 * Math.log10(sum2 / quietCount) * 10) / 10;
}

/**
 * Gain in dB that applies to a source.
 *
 * @param volumeLevelDb The measured volume level of the source; `null` = not measured yet or silent.
 */
export function getAppliedGainDb(volumeSetting: VolumeSetting, volumeLevelDb: number | null): number {
  if (volumeSetting.mode === "off") return 0;
  if (volumeSetting.mode === "manual") {
    const [minDb, maxDb] = VOLUME_MANUAL_RANGE_DB;
    return Math.min(maxDb, Math.max(minDb, volumeSetting.manualGainDb));
  }
  // Automatic, but not measured yet: change nothing until the analysis has run.
  if (volumeLevelDb === null) return 0;
  const gainDb = VOLUME_TARGET_DB - volumeLevelDb;
  return Math.round(Math.min(VOLUME_MAX_BOOST_DB, Math.max(VOLUME_MAX_CUT_DB, gainDb)) * 10) / 10;
}

/** Whether processing happens at all (otherwise pass the audio through unchanged). */
function isVolumeApplied(volumeSetting: VolumeSetting, appliedGainDb: number): boolean {
  return volumeSetting.mode !== "off" && (appliedGainDb !== 0 || volumeSetting.compress);
}

/** What is done to a source's sound, in the montage video and when listening in the app alike. */
export interface AppliedVolume {
  gainDb: number;
  /** Whether the compressor (`COMPRESSOR`) raises quiet passages. */
  compress: boolean;
}

/**
 * Gain and compressor that apply to a source.
 *
 * @param volumeLevelDb The measured volume level of the source; `null` = not measured yet or silent. Only “auto”
 *   needs it.
 * @returns `null` when the sound stays as it is in the file.
 */
export function getAppliedVolume(volumeSetting: VolumeSetting, volumeLevelDb: number | null): AppliedVolume | null {
  const gainDb = getAppliedGainDb(volumeSetting, volumeLevelDb);
  return isVolumeApplied(volumeSetting, gainDb) ? { gainDb, compress: volumeSetting.compress } : null;
}

/** dB → factor for the amplitude (+6 dB ≈ double). */
export const toGain = (db: number) => 10 ** (db / 20);
