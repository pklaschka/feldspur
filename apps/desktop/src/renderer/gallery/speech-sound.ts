/**
 * An invented sound that behaves like speech recorded by two devices: syllables with the swings of a voice, pauses,
 * short clicks. For the states of the gallery that show a waveform closely, where peaks made up column by column would
 * hide what a decoded file does. The same function gives the same sound at any fineness, so the pictures of all views
 * fit together.
 */
import { SECOND_DURATION_MS } from "@feldspur/core/time";
import type { Peaks } from "@feldspur/core/waveform";

/** How a device recorded the sound (`createSpeechPeaks`). */
export interface SpeechRecording {
  /** Where the sound's moment 0 lies in the file, in ms from its start: right in a click of `CLICK_DURATION_MS`. */
  soundStartMediaMs: number;
  /** How loud the device recorded the sound; 1 is as loud as a file can hold. */
  loudness: number;
  /** How loud the device's own noise is, against the sound. */
  noiseLevel: number;
}

/** How long a click sounds, such as that of a pen. */
const CLICK_DURATION_MS = 2;

/** Clicks return after this time. */
const CLICK_DISTANCE_MS = 1370;

/** Samples per ms up to a second: what recorders and cameras store. */
const SAMPLES_PER_MS = 48;

/** Samples per ms for longer parts: still three for every swing of a click, and quick enough for half a minute. */
const COARSE_SAMPLES_PER_MS = 10;

/** How long a syllable and the gap after it last together. */
const SYLLABLE_DISTANCE_MS = 210;

/** About one in so many syllables is left out: a pause between two words. */
const SYLLABLES_PER_PAUSE = 5;

/** The peaks of a part of a recording of the sound, made from its samples as the main process does it (`readPeaks`). */
export function createSpeechPeaks(
  fromMediaMs: number,
  toMediaMs: number,
  bucketCount: number,
  recording: SpeechRecording,
): Peaks {
  const durationMs = toMediaMs - fromMediaMs;
  const samplesPerMs = durationMs <= SECOND_DURATION_MS ? SAMPLES_PER_MS : COARSE_SAMPLES_PER_MS;
  const sampleCount = Math.round(durationMs * samplesPerMs);
  const min = new Float32Array(bucketCount);
  const max = new Float32Array(bucketCount);
  for (let sampleIndex = 0; sampleIndex < sampleCount; sampleIndex++) {
    const atMediaMs = fromMediaMs + sampleIndex / samplesPerMs;
    if (atMediaMs < 0) continue;
    const noise = recording.noiseLevel * getNoise(Math.round(atMediaMs * SAMPLES_PER_MS));
    const sample = recording.loudness * (getSpeechSample(atMediaMs - recording.soundStartMediaMs) + noise);
    const bucket = Math.floor((sampleIndex * bucketCount) / sampleCount);
    min[bucket] = Math.min(min[bucket]!, sample);
    max[bucket] = Math.max(max[bucket]!, sample);
  }
  const rms = max.map((level) => level / 2);
  return { fromMediaMs, toMediaMs, bucketMs: durationMs / bucketCount, min, max, rms };
}

/** The sound itself, −1 … 1, at a time from its moment 0. */
function getSpeechSample(atMs: number): number {
  const clickIndex = Math.round(atMs / CLICK_DISTANCE_MS);
  const sinceClickMs = atMs - clickIndex * CLICK_DISTANCE_MS;
  if (sinceClickMs >= 0 && sinceClickMs < CLICK_DURATION_MS) {
    return 0.9 * Math.sin(2 * Math.PI * 3 * sinceClickMs) * Math.exp(-sinceClickMs);
  }
  const syllableIndex = Math.floor(atMs / SYLLABLE_DISTANCE_MS);
  const isPause = (((syllableIndex * 7) % 11) + 13) % SYLLABLES_PER_PAUSE === 0;
  if (isPause) return 0;
  const syllableDurationMs = 110 + 70 * getUnevenness(syllableIndex);
  const sinceSyllableMs = atMs - syllableIndex * SYLLABLE_DISTANCE_MS;
  if (sinceSyllableMs > syllableDurationMs) return 0;
  // Swells quickly and dies away slowly, as a syllable does.
  const swell = Math.min(1, sinceSyllableMs / 18) * (1 - sinceSyllableMs / syllableDurationMs) ** 0.7;
  const loudness = 0.12 + 0.4 * getUnevenness(syllableIndex + 100);
  const pitchPerMs = 0.11 + 0.05 * getUnevenness(syllableIndex + 200);
  // The voice's own swing and two of its overtones, the higher ones dying away within each swing.
  const swingFraction = (sinceSyllableMs * pitchPerMs) % 1;
  const overtones =
    Math.sin(2 * Math.PI * 5 * swingFraction) * Math.exp(-3 * swingFraction) +
    0.5 * Math.sin(2 * Math.PI * 13 * swingFraction) * Math.exp(-5 * swingFraction);
  return loudness * swell * (0.35 * Math.sin(2 * Math.PI * swingFraction) + 0.8 * overtones);
}

/** The hiss of a device at a sample, −1 … 1. */
function getNoise(sampleIndex: number): number {
  return 2 * getUnevenness(sampleIndex) - 1;
}

/** Between 0 and 1, different for every index but always the same for one. */
function getUnevenness(index: number): number {
  const scattered = Math.sin(index * 12.9898) * 43_758.5453;
  return scattered - Math.floor(scattered);
}
