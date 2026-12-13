/**
 * Media for the gallery states of the room “Zeitachse”: a silent recording in place of every original, so players
 * load and can play, and the gallery's picture in place of every photo.
 */
import { toMilliseconds } from "@feldspur/core/time";
import type { ReactNode } from "react";
import { MediaAddressProvider } from "../platform/index.ts";
import { VIEW } from "./fixtures.ts";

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
function getSilentRecordingAddress(): string {
  if (silentRecordingAddress) return silentRecordingAddress;
  // One sample goes with the header (44 + 1 bytes, a whole number of base64 groups); the rest are groups of three.
  const groupCount = Math.ceil(((SILENT_RECORDING_DURATION_MS / 1000) * SILENT_RECORDING_SAMPLE_RATE - 1) / 3);
  const sampleCount = 1 + 3 * groupCount;
  const header = new DataView(new ArrayBuffer(45));
  const writeText = (offset: number, text: string) =>
    [...text].forEach((character, index) => header.setUint8(offset + index, character.charCodeAt(0)));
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
const PHOTO_IDS = new Set(VIEW.rows.filter((row) => row.kind === "photo").map((row) => row.id));

/** Shows the state with photos that show a picture and recordings whose players can be moved. */
export function withPicturesAndPlayableRecordings(render: () => ReactNode): () => ReactNode {
  const getAddress = (sourceId: string) => (PHOTO_IDS.has(sourceId) ? PICTURE_ADDRESS : getSilentRecordingAddress());
  return () => <MediaAddressProvider value={getAddress}>{render()}</MediaAddressProvider>;
}

/** Shows the state with players that can play (`getSilentRecordingAddress`). */
export function withPlayableRecordings(render: () => ReactNode): () => ReactNode {
  return () => <MediaAddressProvider value={getSilentRecordingAddress}>{render()}</MediaAddressProvider>;
}
