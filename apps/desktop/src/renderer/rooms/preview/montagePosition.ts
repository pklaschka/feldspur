/**
 * A position of the montage as a time of the session and back. The montage in real time and the one that skips the
 * gaps between episodes count differently: the same second shows different moments. So what the room remembers and
 * hands on is always the session time (`PlainDateTimeMs`); with it one stays at the same moment of the session when
 * “Zwischenzeiten überspringen” switches. Pure functions over the shots of the montage (`MontagePreview.shots`).
 */
import type { PlainDateTimeMs } from "@feldspur/core/time";
import type { MontagePreview, PreviewShot } from "../../../shared/api.ts";

/** Whether a shot stands for a skipped gap: a card that shows the start of the gap, however far it has run. */
const isGapCard = (previewShot: PreviewShot) => previewShot.kind === "card";

/**
 * The session time at a position of the montage.
 *
 * @param montageMs Position in ms from the start of the montage; before the start counts as the start, after the end
 *   as the end.
 * @returns In a card the start of the gap it stands for. `null` for a montage without shots.
 */
export function getPlainDateTimeMsAtMontageMs(
  montagePreview: MontagePreview,
  montageMs: number,
): PlainDateTimeMs | null {
  const previewShot =
    montagePreview.shots.find((candidate) => montageMs < candidate.toMontageMs) ?? montagePreview.shots.at(-1);
  if (!previewShot) return null;
  if (isGapCard(previewShot)) return previewShot.startPlainDateTimeMs;
  const shotDurationMs = previewShot.toMontageMs - previewShot.fromMontageMs;
  const intoShotMs = Math.min(Math.max(montageMs - previewShot.fromMontageMs, 0), shotDurationMs);
  return previewShot.startPlainDateTimeMs + intoShotMs;
}

/**
 * The position of the montage at a session time.
 *
 * @returns In ms from the start of the montage. Inside a skipped gap the start of its card, before the first shot 0,
 *   after the last shot its end; 0 for a montage without shots.
 */
export function getMontageMsAtPlainDateTimeMs(
  montagePreview: MontagePreview,
  plainDateTimeMs: PlainDateTimeMs,
): number {
  const { shots } = montagePreview;
  for (const [shotIndex, previewShot] of shots.entries()) {
    const isLastShot = shotIndex === shots.length - 1;
    // A card lasts, in session time, until the shot after it begins; a shot of recordings as long as it runs.
    const endPlainDateTimeMs = isGapCard(previewShot)
      ? (shots[shotIndex + 1]?.startPlainDateTimeMs ?? previewShot.startPlainDateTimeMs)
      : previewShot.startPlainDateTimeMs + (previewShot.toMontageMs - previewShot.fromMontageMs);
    if (plainDateTimeMs >= endPlainDateTimeMs && !isLastShot) continue;
    if (plainDateTimeMs <= previewShot.startPlainDateTimeMs || isGapCard(previewShot)) return previewShot.fromMontageMs;
    return Math.min(
      previewShot.fromMontageMs + (plainDateTimeMs - previewShot.startPlainDateTimeMs),
      previewShot.toMontageMs,
    );
  }
  return 0;
}
