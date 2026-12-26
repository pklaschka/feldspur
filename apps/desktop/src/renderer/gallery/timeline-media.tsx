/**
 * Media for the gallery states of the room “Zeitachse”: a silent recording in place of every original, so players
 * load and can play, and the gallery's picture in place of every photo.
 */
import { toMilliseconds } from "@feldspur/core/time";
import type { Peaks } from "@feldspur/core/waveform";
import type { ReactNode } from "react";
import { MediaAddressProvider } from "../platform/index.ts";
import { SESSION_VIEW } from "./fixtures.ts";

/** Long enough for the reference of the suggestion, which is listened to from 22:15 on. */
const SILENT_RECORDING_DURATION_MS = toMilliseconds({ minutes: 23 });
/** The fewest samples a player takes, so the silence stays small. */
const SILENT_RECORDING_SAMPLE_RATE = 3000;

let silentRecordingAddress: string | null = null;

/**
 * The address of a silent WAV file (8 bit, mono) in place of every original, made once: players load it and can
 * play, where the gallery's picture would make them report an error. A `data:` address, as the page's content
 * security policy allows no other for media.
 */
export function getSilentRecordingAddress(): string {
  if (silentRecordingAddress) return silentRecordingAddress;
  // One sample goes with the header (44 + 1 bytes, a whole number of base64 groups); the rest are groups of three.
  const groupCount = Math.ceil(((SILENT_RECORDING_DURATION_MS / 1000) * SILENT_RECORDING_SAMPLE_RATE - 1) / 3);
  const sampleCount = 1 + 3 * groupCount;
  const header = new DataView(new ArrayBuffer(45));
  const writeText = (offset: number, text: string) =>
    [...text].forEach((character, characterIndex) => header.setUint8(offset + characterIndex, character.charCodeAt(0)));
  writeText(0, "RIFF");
  header.setUint32(4, 36 + sampleCount, true);
  writeText(8, "WAVEfmt ");
  header.setUint32(16, 16, true); // size of the format chunk
  header.setUint16(20, 1, true); // PCM
  header.setUint16(22, 1, true); // mono
  header.setUint32(24, SILENT_RECORDING_SAMPLE_RATE, true);
  header.setUint32(28, SILENT_RECORDING_SAMPLE_RATE, true); // bytes per second
  header.setUint16(32, 1, true); // bytes per sample
  header.setUint16(34, 8, true); // bits per sample
  writeText(36, "data");
  header.setUint32(40, sampleCount, true);
  // 128 is the middle of unsigned 8-bit samples: silence. Three of them are “gICA” in base64.
  header.setUint8(44, 128);
  const headerText = String.fromCharCode(...new Uint8Array(header.buffer));
  silentRecordingAddress = `data:audio/wav;base64,${btoa(headerText)}${"gICA".repeat(groupCount)}`;
  return silentRecordingAddress;
}

/** The gallery's picture, in place of every photo. */
const PICTURE_ADDRESS = new URL("./picture.svg", import.meta.url).href;
/** The photos of the session: they show the picture, where a silent recording would show nothing. */
const PHOTO_IDS = new Set(
  SESSION_VIEW.sources.filter((source) => source.sourceKind === "photo").map((source) => source.id),
);

/** Shows the state with photos that show a picture and recordings whose players can be moved. */
export function withPicturesAndPlayableRecordings(render: () => ReactNode): () => ReactNode {
  const getAddress = (sourceId: string) => (PHOTO_IDS.has(sourceId) ? PICTURE_ADDRESS : getSilentRecordingAddress());
  return () => <MediaAddressProvider value={getAddress}>{render()}</MediaAddressProvider>;
}

/** Shows the state with players that can play (`getSilentRecordingAddress`). */
export function withPlayableRecordings(render: () => ReactNode): () => ReactNode {
  return () => <MediaAddressProvider value={getSilentRecordingAddress}>{render()}</MediaAddressProvider>;
}

/**
 * Waveform peaks in place of a real sound track: quiet, uneven noise with one loud moment at a point of the file, the
 * same for every file, so two waveforms have something to lay over each other.
 *
 * @param loudMomentMediaMs Where the loud moment lies, in ms from the start of the file.
 */
export function createPeaksWithLoudMoment(
  fromMediaMs: number,
  toMediaMs: number,
  bucketCount: number,
  loudMomentMediaMs: number,
): Peaks {
  const bucketMs = (toMediaMs - fromMediaMs) / bucketCount;
  const max = Float32Array.from({ length: bucketCount }, (_, bucket) => {
    const distanceMs = Math.abs(fromMediaMs + bucket * bucketMs - loudMomentMediaMs);
    const noise = 0.004 + ((Math.round((fromMediaMs + bucket * bucketMs) / bucketMs) * 37) % 7) / 900;
    return distanceMs < 40 ? 0.9 : distanceMs < 160 ? 0.12 - distanceMs / 2000 : noise;
  });
  return { fromMediaMs, toMediaMs, bucketMs, max, min: max.map((level) => -level), rms: max.map((level) => level / 2) };
}
