/**
 * A position of the montage as a time of the session and back. The montage in real time and the one that skips the
 * gaps between episodes count differently: the same second shows different moments. So what the room remembers and
 * hands on is always the session time (`PlainDateTimeMs`); with it one stays at the same moment of the session when
 * “Zwischenzeiten überspringen” switches. Pure functions over the shots of the montage (`MontagePreview.shots`).
 */
import { type PlainDateTimeMs, SECOND_DURATION_MS } from "@feldspur/core/time";
import type { MontagePreview, MontagePreviewShot } from "../../../../shared/api/index.ts";
import { findShotIndexAt } from "../../../model/index.ts";

/**
 * The session time at a position of the montage.
 *
 * @param montageMs Position in ms from the start of the montage; before the start counts as the start, after the end
 *   as the end.
 * @returns In a card the start of the gap it stands for; in the last half frame of a card the start of the shot after
 *   it, because shots begin on whole frames and the lines of the session transcript do not: the first line of an
 *   episode may begin that much before its shot. `null` for a montage without shots.
 */
export function getPlainDateTimeMsAtMontageMs(
  montagePreview: MontagePreview,
  montageMs: number,
): PlainDateTimeMs | null {
  const shotIndex = findShotIndexAt(montagePreview.shots, montageMs);
  const montagePreviewShot = montagePreview.shots[shotIndex];
  if (!montagePreviewShot) return null;
  if (isGapCard(montagePreviewShot)) {
    const isRoundedIntoCard =
      montagePreviewShot.toMontageMs - montageMs <= SECOND_DURATION_MS / montagePreview.format.fps / 2;
    const nextShot = isRoundedIntoCard ? montagePreview.shots[shotIndex + 1] : undefined;
    return (nextShot ?? montagePreviewShot).startPlainDateTimeMs;
  }
  const shotDurationMs = montagePreviewShot.toMontageMs - montagePreviewShot.fromMontageMs;
  const intoShotMs = Math.min(Math.max(montageMs - montagePreviewShot.fromMontageMs, 0), shotDurationMs);
  return montagePreviewShot.startPlainDateTimeMs + intoShotMs;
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
  for (const [shotIndex, montagePreviewShot] of shots.entries()) {
    const isLastShot = shotIndex === shots.length - 1;
    // A card lasts, in session time, until the shot after it begins; a shot of recordings as long as it runs.
    const endPlainDateTimeMs = isGapCard(montagePreviewShot)
      ? (shots[shotIndex + 1]?.startPlainDateTimeMs ?? montagePreviewShot.startPlainDateTimeMs)
      : montagePreviewShot.startPlainDateTimeMs + (montagePreviewShot.toMontageMs - montagePreviewShot.fromMontageMs);
    if (plainDateTimeMs >= endPlainDateTimeMs && !isLastShot) continue;
    if (plainDateTimeMs <= montagePreviewShot.startPlainDateTimeMs || isGapCard(montagePreviewShot))
      return montagePreviewShot.fromMontageMs;
    return Math.min(
      montagePreviewShot.fromMontageMs + (plainDateTimeMs - montagePreviewShot.startPlainDateTimeMs),
      montagePreviewShot.toMontageMs,
    );
  }
  return 0;
}

/** Whether a shot stands for a skipped gap: a card that shows the start of the gap, however far it has run. */
function isGapCard(montagePreviewShot: MontagePreviewShot) {
  return montagePreviewShot.kind === "card";
}
