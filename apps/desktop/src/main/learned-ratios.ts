/**
 * What this computer learned about its own exports, for the estimates of the size (`montage-size.ts`) and the duration
 * (`export-duration.ts`) of a montage video: the ratios of the last few exports, one small file per estimate in the
 * user data folder (not in the project file, since another computer renders differently).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { app } from "electron";

/** This many exports feed into an estimate (the most recent). */
const KEPT_RATIO_COUNT = 5;

/** The files, each with the ratios of one estimate. The German names stay, as they are on the researchers' machines. */
const RATIO_FILE_NAMES = {
  /** Actual to estimated size of the montage video. */
  montageSize: "groessenschaetzung.json",
  /** Rendering time to length of the montage, for a picture as in the default format. */
  montageRenderDuration: "dauerschaetzung.json",
} as const satisfies Record<string, string>;
/** An estimate this computer refines with its own exports (`RATIO_FILE_NAMES`). */
type LearnedEstimate = keyof typeof RATIO_FILE_NAMES;

const getRatioFilePath = (learnedEstimate: LearnedEstimate) =>
  join(app.getPath("userData"), RATIO_FILE_NAMES[learnedEstimate]);

/** The kept ratios, most recent last; none if the file is missing or unreadable. */
function getStoredRatios(learnedEstimate: LearnedEstimate): number[] {
  try {
    const storedEstimate = JSON.parse(readFileSync(getRatioFilePath(learnedEstimate), "utf8")) as { ratios?: unknown };
    return Array.isArray(storedEstimate.ratios)
      ? storedEstimate.ratios.filter((ratio): ratio is number => typeof ratio === "number" && ratio > 0)
      : [];
  } catch {
    return [];
  }
}

/**
 * The mean of the kept ratios; geometric, so that half and twice as much cancel out.
 *
 * @returns null while this computer has learned nothing for this estimate.
 */
export function getLearnedRatio(learnedEstimate: LearnedEstimate): number | null {
  const ratios = getStoredRatios(learnedEstimate);
  if (!ratios.length) return null;
  return Math.exp(ratios.reduce((logSum, ratio) => logSum + Math.log(ratio), 0) / ratios.length);
}

/** Keeps the ratio of one more export; the oldest one goes. @throws If the file cannot be written. */
export function learnRatio(learnedEstimate: LearnedEstimate, ratio: number): void {
  const ratios = [...getStoredRatios(learnedEstimate), ratio].slice(-KEPT_RATIO_COUNT);
  const ratioFilePath = getRatioFilePath(learnedEstimate);
  mkdirSync(dirname(ratioFilePath), { recursive: true });
  writeFileSync(ratioFilePath, JSON.stringify({ ratios }, null, 2));
}
