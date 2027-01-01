/**
 * What the kinds of montage mean, for readers who do not know Feldspur: “Echtzeit” and “Episoden” appear in many places
 * of an export; the LIESMICH and the exported viewer each explain them once.
 */
import type { MontageMode } from "@feldspur/core/montage";

/** Completes “the montage is …”, without the name of the kind (`MONTAGE_MODES`). */
export const MONTAGE_MODE_EXPLANATIONS = {
  realtime: "ungeschnitten, so lang wie der Einsatz",
  episodes: "geschnitten, die Zeit zwischen den Episoden ist übersprungen",
} as const satisfies Record<MontageMode, string>;
