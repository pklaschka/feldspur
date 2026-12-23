/**
 * Size estimate of the montage video, refined on this machine. How big the file really gets depends on the encoder
 * (VideoToolbox, Media Foundation, libx264 …) and on the picture. After each export the app remembers, in the user data
 * folder (not in the project file), by which factor the estimate was off, and applies it in future.
 *
 * Belongs to the “Ausgeben” (export) step: `export.ts` shows the estimate in the preview (`estimateMontageSize`) and
 * learns after each export with video (`learnMontageSize`). The base estimate comes from `packages/media`.
 */
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { app } from "electron";
import { createSessionTranscript, estimateMontageBytes, log, type MontageFormat } from "@feldspur/media";
import type { ProjectStore } from "@feldspur/core";

/** This many exports feed into the factor (the most recent). */
const KEPT_RATIO_COUNT = 5;

const getSizeEstimateFilePath = () => join(app.getPath("userData"), "groessenschaetzung.json");

/** The kept ratios of actual to estimated size, most recent last; none if the file is missing or unreadable. */
function getStoredSizeRatios(): number[] {
  try {
    const storedEstimate = JSON.parse(readFileSync(getSizeEstimateFilePath(), "utf8")) as { ratios?: unknown };
    return Array.isArray(storedEstimate.ratios)
      ? storedEstimate.ratios.filter((ratio): ratio is number => typeof ratio === "number" && ratio > 0)
      : [];
  } catch {
    return [];
  }
}

/** Mean factor actual/estimated (geometric, so 0.5 and 2 cancel out); 1 without exports. */
export function getSizeFactor(ratios: number[] = getStoredSizeRatios()): number {
  if (!ratios.length) return 1;
  return Math.exp(ratios.reduce((logSum, ratio) => logSum + Math.log(ratio), 0) / ratios.length);
}

/** Estimate for the preview in format `format` (resolution, frame rate, quality), with the learned factor. */
export function estimateMontageSize(
  sessionTranscript: Parameters<typeof estimateMontageBytes>[0],
  format: MontageFormat,
): {
  video: number;
  deviceTracks: number;
} {
  const raw = estimateMontageBytes(sessionTranscript, format);
  const sizeFactorNow = getSizeFactor();
  return { video: Math.round(raw.video * sizeFactorNow), deviceTracks: Math.round(raw.deviceTracks * sizeFactorNow) };
}

/** After an export: compare the video's real size with the estimate and update the factor. */
export function learnMontageSize(
  store: ProjectStore,
  sessionId: string,
  mode: Parameters<typeof createSessionTranscript>[2],
  videoPath: string,
  deviceTracks: boolean,
  format: MontageFormat,
): void {
  try {
    const raw = estimateMontageBytes(createSessionTranscript(store, sessionId, mode), format);
    const estimated = raw.video + (deviceTracks ? raw.deviceTracks : 0);
    const actual = statSync(videoPath).size;
    if (estimated <= 0 || actual <= 0) return;
    const ratios = [...getStoredSizeRatios(), actual / estimated].slice(-KEPT_RATIO_COUNT);
    mkdirSync(dirname(getSizeEstimateFilePath()), { recursive: true });
    writeFileSync(getSizeEstimateFilePath(), JSON.stringify({ ratios }, null, 2));
    log(
      "export",
      `montage video size: estimated ${estimated} B, actual ${actual} B, factor now ${getSizeFactor(ratios).toFixed(2)}`,
    );
  } catch {
    // Only an estimate: if learning fails, the old factor stays.
  }
}
