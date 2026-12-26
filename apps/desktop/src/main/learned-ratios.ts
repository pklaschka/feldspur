/**
 * What this computer learned about its own exports, for the estimates of the size (`montage-size.ts`) and the duration
 * (`export-duration.ts`) of a montage video: the ratios of the last few exports, one small file per estimate in the
 * user data folder (not in the project file, since another computer renders differently). The ratios are kept per kind
 * of montage video (its quality level, its format): what a kind taught itself counts more than what the others did.
 *
 * Files from before v0.6.0 hold one list without kinds, measured against another base; they are not read any more and
 * replaced by the next export.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { app } from "electron";

/** This many exports feed into an estimate per kind of montage video (the most recent). */
const KEPT_RATIO_COUNT = 5;

/** The files, each with the ratios of one estimate. The German names stay, as they are on the researchers' machines. */
const RATIO_FILE_NAMES = {
  /** Actual to estimated size of the picture of the montage video; per quality level. */
  montagePictureSize: "groessenschaetzung.json",
  /** Rendering time to work of rendering, for a picture as in the default format; per resolution and frame rate. */
  montageRenderDuration: "dauerschaetzung.json",
} as const satisfies Record<string, string>;
/** An estimate this computer refines with its own exports (`RATIO_FILE_NAMES`). */
type LearnedEstimate = keyof typeof RATIO_FILE_NAMES;

/**
 * The mean of the ratios learned for a kind of montage video, or, while there are none, of those of all other kinds;
 * geometric, so that half and twice as much cancel out.
 *
 * @returns null while this computer has learned nothing for this estimate.
 */
export function getLearnedRatio(learnedEstimate: LearnedEstimate, montageVideoKind: string): number | null {
  const ratiosByMontageVideoKind = getStoredRatiosByMontageVideoKind(learnedEstimate);
  const ownRatios = ratiosByMontageVideoKind[montageVideoKind] ?? [];
  const ratios = ownRatios.length ? ownRatios : Object.values(ratiosByMontageVideoKind).flat();
  if (!ratios.length) return null;
  return Math.exp(ratios.reduce((logSum, ratio) => logSum + Math.log(ratio), 0) / ratios.length);
}

/**
 * Keeps the ratio of one more export of a kind of montage video; the oldest one of this kind goes.
 *
 * @throws If the file cannot be written.
 */
export function learnRatio(learnedEstimate: LearnedEstimate, montageVideoKind: string, ratio: number): void {
  const ratiosByMontageVideoKind = getStoredRatiosByMontageVideoKind(learnedEstimate);
  const ratios = [...(ratiosByMontageVideoKind[montageVideoKind] ?? []), ratio].slice(-KEPT_RATIO_COUNT);
  const ratioFilePath = getRatioFilePath(learnedEstimate);
  mkdirSync(dirname(ratioFilePath), { recursive: true });
  writeFileSync(
    ratioFilePath,
    JSON.stringify({ ratiosByKind: { ...ratiosByMontageVideoKind, [montageVideoKind]: ratios } }, null, 2),
  );
}

/**
 * The kept ratios per kind of montage video, most recent last; empty if the file is missing or unreadable.
 *
 * Read from the file each time: it holds a few hundred bytes. A running export asks twice with every report of its
 * progress (`getExportTimeProgress`), which during the check of the originals is once per megabyte read, so some 20,000
 * small reads for 10 GB that take a minute to check. Should that ever show, the parsed file belongs into a variable
 * that `learnRatio` renews.
 */
function getStoredRatiosByMontageVideoKind(learnedEstimate: LearnedEstimate): Record<string, number[]> {
  try {
    const { ratiosByKind } = JSON.parse(readFileSync(getRatioFilePath(learnedEstimate), "utf8")) as {
      ratiosByKind?: Record<string, unknown>;
    };
    return Object.fromEntries(
      Object.entries(ratiosByKind ?? {}).map(([montageVideoKind, ratios]) => [
        montageVideoKind,
        Array.isArray(ratios) ? ratios.filter(isRatio) : [],
      ]),
    );
  } catch {
    return {};
  }
}

function getRatioFilePath(learnedEstimate: LearnedEstimate) {
  return join(app.getPath("userData"), RATIO_FILE_NAMES[learnedEstimate]);
}

function isRatio(value: unknown): value is number {
  return typeof value === "number" && value > 0;
}
