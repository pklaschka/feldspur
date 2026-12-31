/**
 * Volume of a recording: field recordings differ a lot in loudness (lavalier mic right at the mouth, camera three
 * metres away). Every audio and video source gets a gain so that all of them sound about equally loud, whether it is
 * speech, music or animals, and on request a compressor that brings quiet passages closer to loud ones.
 *
 * Applies with the same values when listening in the app (Web Audio) and in the montage video (FFmpeg). The
 * original files stay unchanged. Without Node, so the UI can use it directly.
 *
 * Who uses it: the audio analysis measures the volume level (`packages/media/src/analysis/analyze.ts`), the montage builds the
 * FFmpeg filters from it (`packages/media/src/analysis/audio.ts`), the sidebar of a recording sets it
 * (`apps/desktop/src/renderer/rooms/timeline/playback/volume/VolumeControl.tsx`), and whatever lets a recording sound in the app
 * routes it through the same gain, compressor and limiter (`apps/desktop/src/renderer/platform/volume/volumeRouting.ts`).
 * All of them ask `getAppliedVolume` what is done to the sound. The setting per source is saved in
 * `Source.volumeMode`, `volumeManualGainDb` and `isVolumeCompressed` (`packages/core/src/model.ts`); `getVolumeSetting`
 * is the one place that reads it from there.
 */
import { roundToDecimals } from "./round.ts";
import { toMilliseconds } from "./time.ts";
import type { Source } from "./model.ts";

/**
 * “auto” = match to the common volume level, “manual” = by hand, “off” = audio unchanged; the list is the stored
 * `Source.volumeMode` (`packages/core/src/model.ts`).
 */
export type VolumeMode = Source["volumeMode"];

/** How loud a source plays: the setting the person makes per recording. */
export interface VolumeSetting {
  volumeMode: VolumeMode;
  /** The gain by hand, in dB. Only counts for “manual”, but is kept in the other modes. */
  volumeManualGainDb: number;
  /** Whether the compressor raises quiet passages. */
  isVolumeCompressed: boolean;
}

/** What is done to a source's sound, in the montage video and when listening in the app alike. */
export interface AppliedVolume {
  gainDb: number;
  /** Whether the compressor (`COMPRESSOR`) raises quiet passages. */
  isVolumeCompressed: boolean;
}

/** Volume level that “automatisch” (automatic) matches to (dBFS, mean over the loud passages). */
export const VOLUME_TARGET_DB = -20;
/** Limits of the automatic gain: do not pull very quiet recordings up into the noise. */
export const VOLUME_MAX_BOOST_DB = 30;
/** Counterpart: lower very loud recordings by at most this much. */
export const VOLUME_MAX_CUT_DB = -20;
/** Limits for “von Hand” (by hand). */
export const VOLUME_MANUAL_RANGE_DB = [-30, 40] as const;

/** Level above which the compressor attenuates (`COMPRESSOR.thresholdDb`). */
const COMPRESSOR_THRESHOLD_DB = -32;
/** How strongly the compressor attenuates above the threshold, 1:ratio (`COMPRESSOR.ratio`). */
const COMPRESSOR_RATIO = 4;

/**
 * Compressor “leise Stellen anheben” (raise quiet passages). Values chosen the same for Web Audio
 * (DynamicsCompressorNode) and FFmpeg (acompressor). Above the threshold the level is attenuated at a ratio of
 * 1:ratio, the makeup gain then raises everything again: quiet speakers move closer to loud ones.
 *
 * The makeup gain follows the formula Web Audio has built in (specification: (1 / gain at 0 dBFS)^0.6). FFmpeg gets
 * it explicitly so both sound the same.
 */
export const COMPRESSOR = {
  thresholdDb: COMPRESSOR_THRESHOLD_DB,
  ratio: COMPRESSOR_RATIO,
  kneeDb: 8,
  attackDurationMs: toMilliseconds({ milliseconds: 5 }),
  releaseDurationMs: toMilliseconds({ milliseconds: 250 }),
  /** 0.6 · |threshold| · (1 − 1/ratio), as Web Audio applies it itself; to a tenth of a dB. */
  makeupDb: roundToDecimals(0.6 * Math.abs(COMPRESSOR_THRESHOLD_DB) * (1 - 1 / COMPRESSOR_RATIO), 1),
} as const;
/** Limiter at the end, so amplified peaks do not clip. */
export const LIMIT_DB = -1;

/** Below this level (dBFS) the envelope is silence or noise and does not count for the volume level. */
const SILENCE_GATE_DB = -60;
/** What lies this many dB below the mean of the audible rest does not count either (pauses, distant sound). */
const RELATIVE_GATE_DB = 15;

/** The volume setting of a source: only its three fields, without the rest of the source. */
export function getVolumeSetting({ volumeMode, volumeManualGainDb, isVolumeCompressed }: VolumeSetting): VolumeSetting {
  return { volumeMode, volumeManualGainDb, isVolumeCompressed };
}

/**
 * Volume level from the envelope (dBFS per 10 ms): based on EBU R 128 with two thresholds. First silence and noise
 * drop out (below `SILENCE_GATE_DB`), then everything more than `RELATIVE_GATE_DB` below the mean of the rest. The
 * mean power that remains is the level of what is audible, speech or any other sound. Long pauses therefore barely
 * change it. null if nothing is audible.
 */
export function getVolumeLevelDb(envelopeDb: ArrayLike<number>): number | null {
  const audibleMeanDb = getMeanPowerDb(envelopeDb, SILENCE_GATE_DB);
  if (audibleMeanDb === null) return null;
  const volumeLevelDb = getMeanPowerDb(envelopeDb, Math.max(SILENCE_GATE_DB, audibleMeanDb - RELATIVE_GATE_DB));
  // Rounded to a tenth of a dB, finer than anyone can hear.
  return volumeLevelDb === null ? null : roundToDecimals(volumeLevelDb, 1);
}

/**
 * Gain in dB that applies to a source.
 *
 * @param volumeLevelDb The measured volume level of the source; `null` = not measured yet or silent.
 */
export function getAppliedGainDb(volumeSetting: VolumeSetting, volumeLevelDb: number | null): number {
  if (volumeSetting.volumeMode === "off") return 0;
  if (volumeSetting.volumeMode === "manual") {
    const [minDb, maxDb] = VOLUME_MANUAL_RANGE_DB;
    return Math.min(maxDb, Math.max(minDb, volumeSetting.volumeManualGainDb));
  }
  // Automatic, but not measured yet: change nothing until the analysis has run.
  if (volumeLevelDb === null) return 0;
  const gainDb = VOLUME_TARGET_DB - volumeLevelDb;
  return roundToDecimals(Math.min(VOLUME_MAX_BOOST_DB, Math.max(VOLUME_MAX_CUT_DB, gainDb)), 1);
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
  return isVolumeApplied(volumeSetting, gainDb)
    ? { gainDb, isVolumeCompressed: volumeSetting.isVolumeCompressed }
    : null;
}

/** dB → factor for the amplitude (+6 dB ≈ double). */
export function toGain(db: number) {
  return 10 ** (db / 20);
}

/** The mean power of the levels above `gateDb`, back in dB; null if none lies above it. */
function getMeanPowerDb(envelopeDb: ArrayLike<number>, gateDb: number): number | null {
  // The power (10^(dB/10)) is averaged, not the dB value.
  let powerSum = 0;
  let gatedCount = 0;
  for (let index = 0; index < envelopeDb.length; index++) {
    const levelDb = envelopeDb[index]!;
    if (levelDb > gateDb) {
      powerSum += 10 ** (levelDb / 10);
      gatedCount++;
    }
  }
  return gatedCount ? 10 * Math.log10(powerSum / gatedCount) : null;
}

/** Whether processing happens at all (otherwise pass the audio through unchanged). */
function isVolumeApplied(volumeSetting: VolumeSetting, appliedGainDb: number): boolean {
  return volumeSetting.volumeMode !== "off" && (appliedGainDb !== 0 || volumeSetting.isVolumeCompressed);
}
