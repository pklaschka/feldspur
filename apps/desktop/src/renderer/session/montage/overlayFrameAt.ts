/**
 * What the montage shows at one of its positions, worked out from the shots the main process plans
 * (`packages/media/src/montage-preview.ts`, the same plan as the montage video). Pure functions; the preview sets
 * its tags over the picture from the result (`rooms/preview/embeddedViewer/page/montageStage.ts`).
 */
import { SECOND_DURATION_MS } from "@feldspur/core/time";
import type { OverlayFrame } from "@feldspur/media";
import type { PreviewMedia, PreviewShot } from "../../../shared/api.ts";

/**
 * The overlay at a position of the montage, as in the montage video: by whole seconds from the start of the shot. The
 * time of day runs along except in a card; each file has its position in the original.
 *
 * @param previewShot The shot that runs at `montageMs` (`findShotIndexAt`); before its start, its first second counts.
 * @param montageMs Position in the montage, in ms from its start.
 */
export function getOverlayFrameAt(previewShot: PreviewShot, montageMs: number): OverlayFrame {
  const secondsIntoShot = Math.floor((montageMs - previewShot.fromMontageMs) / SECOND_DURATION_MS);
  const shotOffsetDurationMs = Math.max(0, secondsIntoShot) * SECOND_DURATION_MS;
  const toOverlayMedia = (previewMedia: PreviewMedia) => ({
    label: previewMedia.label,
    fileName: previewMedia.fileName,
    atMediaMs: previewMedia.fromMediaMs + shotOffsetDurationMs,
  });
  const shownSourceIds = new Set(previewShot.videos.map((video) => video.sourceId));
  return {
    montageMs: previewShot.fromMontageMs + shotOffsetDurationMs,
    plainDateTimeMs:
      previewShot.kind === "card"
        ? previewShot.startPlainDateTimeMs
        : previewShot.startPlainDateTimeMs + shotOffsetDurationMs,
    kind: previewShot.kind,
    title: previewShot.title,
    body: previewShot.body,
    tiles: previewShot.videos.map(toOverlayMedia),
    sounds: previewShot.audios.filter((audio) => !shownSourceIds.has(audio.sourceId)).map(toOverlayMedia),
  };
}

/**
 * Which shot runs at a position of the montage.
 *
 * @param shots The shots in their order, without gaps between them (`MontagePreview.shots`).
 * @param montageMs Position in the montage, in ms from its start.
 * @returns The index in `shots`: the first before the start, the last after the end; -1 without shots.
 */
export const findShotIndexAt = (shots: readonly PreviewShot[], montageMs: number): number =>
  shots.length === 0
    ? -1
    : Math.max(
        0,
        shots.findLastIndex((shot) => shot.fromMontageMs <= montageMs),
      );
