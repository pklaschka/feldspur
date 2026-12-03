/**
 * Types for `scripts/check-ffmpeg.mjs` (plain JavaScript that `node` starts directly), so the test
 * `scripts/check-ffmpeg.test.ts` can include it type-checked.
 */
export type Kind = "decoders" | "encoders" | "demuxers" | "muxers" | "filters";
export const REQUIRED: Record<Kind, string[]>;
export function parseList(text: string): Set<string>;
export function missing(
  lists: Partial<Record<string, Set<string>>>,
  required?: Partial<Record<string, string[]>>,
): Partial<Record<string, string[]>>;
export function checkFfmpeg(ffmpeg: string): string[];
