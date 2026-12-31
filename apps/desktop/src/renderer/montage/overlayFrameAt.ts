/**
 * What the montage shows at one of its positions, worked out from the shots the main process plans
 * (`packages/media/src/montage/montage-preview.ts`, the same plan as the montage video). Pure functions; the preview sets
 * its tags over the picture from the result (`rooms/preview/embeddedViewer/page/montageStage.ts`).
 */
import { SECOND_DURATION_MS } from "@feldspur/core/time";
import type { OverlayFrame } from "@feldspur/media";
import type { MontagePreviewMedia, MontagePreviewShot } from "../../shared/api/index.ts";

/**
 * The overlay at a position of the montage, as in the montage video: by whole seconds from the start of the shot. The
 * time of day runs along except in a card; each file has its position in the original.
 *
 * @param montagePreviewShot The shot that runs at `montageMs` (`findShotIndexAt`); before its start, its first second
 *   counts.
 * @param montageMs Position in the montage, in ms from its start.
 */
export function getOverlayFrameAt(montagePreviewShot: MontagePreviewShot, montageMs: number): OverlayFrame {
  const secondsIntoShot = Math.floor((montageMs - montagePreviewShot.fromMontageMs) / SECOND_DURATION_MS);
  const shotOffsetDurationMs = Math.max(0, secondsIntoShot) * SECOND_DURATION_MS;
  const toOverlayMedia = (montagePreviewMedia: MontagePreviewMedia) => ({
    label: montagePreviewMedia.label,
    fileName: montagePreviewMedia.fileName,
    atMediaMs: montagePreviewMedia.fromMediaMs + shotOffsetDurationMs,
  });
  const shownSourceIds = new Set(montagePreviewShot.videos.map((video) => video.sourceId));
  return {
    montageMs: montagePreviewShot.fromMontageMs + shotOffsetDurationMs,
    plainDateTimeMs:
      montagePreviewShot.kind === "card"
        ? montagePreviewShot.startPlainDateTimeMs
        : montagePreviewShot.startPlainDateTimeMs + shotOffsetDurationMs,
    kind: montagePreviewShot.kind,
    title: montagePreviewShot.title,
    body: montagePreviewShot.body,
    tiles: montagePreviewShot.videos.map(toOverlayMedia),
    sounds: montagePreviewShot.audios.filter((audio) => !shownSourceIds.has(audio.sourceId)).map(toOverlayMedia),
  };
}
