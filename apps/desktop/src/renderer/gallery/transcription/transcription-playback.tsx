/**
 * Stand-ins for what the playback column of the room “Transkription” gets from files: recordings whose players can
 * play, and a waveform that looks like speech. Every state of the room that opens a recording takes them, so its
 * picture shows the column as with a real file and not the errors of a missing one.
 */
import type { Peaks } from "@feldspur/core/waveform";
import type { ReactNode } from "react";
import type { VolumeView } from "../../../shared/api.ts";
import type { Platform } from "../../platform/index.ts";
import { showApp } from "../acting.tsx";
import { withPlayableRecordings } from "../timeline/timeline-media.tsx";

/** A volume setting as the design shows it: matched automatically, “Leises anheben” on. */
export const DESIGN_VOLUME: VolumeView = {
  volumeSetting: { volumeMode: "auto", volumeManualGainDb: 0, isVolumeCompressed: true },
  volumeLevelDb: -26,
  isVolumeLevelMeasured: true,
  appliedGainDb: 6,
};

/**
 * The whole app at an address of the room “Transkription”, its recordings able to play and their waveform drawn from
 * made-up peaks.
 *
 * @param calls Replies of the main process that differ in this state; `getWaveformPeaks` among them replaces the
 *   speech-like waveform.
 */
export function showRoomWithPlayableRecordings(at: string, calls: Partial<Platform> = {}): () => ReactNode {
  return withPlayableRecordings(showApp(at, { getWaveformPeaks: getSpeechLikePeaks, ...calls }));
}

/** The reply to `getWaveformPeaks` with the speech-like waveform. */
export async function getSpeechLikePeaks(
  _sourceId: string,
  fromMediaMs: number,
  toMediaMs: number,
  bucketCount: number,
): Promise<Peaks> {
  return createSpeechLikePeaks(fromMediaMs, toMediaMs, bucketCount);
}

/**
 * Waveform peaks in place of a real sound track: stretches of speech of uneven loudness with pauses between them,
 * the same for every file and every run.
 */
function createSpeechLikePeaks(fromMediaMs: number, toMediaMs: number, bucketCount: number): Peaks {
  const bucketMs = (toMediaMs - fromMediaMs) / bucketCount;
  const max = Float32Array.from({ length: bucketCount }, (_, bucketIndex) => {
    const mediaMs = fromMediaMs + bucketIndex * bucketMs;
    // Sentences of about four seconds with a breath between them, syllables within them.
    const sentenceLevel = Math.max(0, Math.sin((mediaMs / 4200) * Math.PI * 2) + 0.55);
    const syllableLevel = 0.55 + 0.45 * Math.sin((mediaMs / 260) * Math.PI * 2);
    const grain = ((Math.round(mediaMs / 40) * 53) % 23) / 23;
    return 0.09 * sentenceLevel * syllableLevel * (0.4 + 0.6 * grain);
  });
  return { fromMediaMs, toMediaMs, bucketMs, max, min: max.map((level) => -level), rms: max.map((level) => level / 2) };
}
