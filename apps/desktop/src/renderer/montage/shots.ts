/**
 * The shots of a montage as the UI asks for them: which one runs at a position, and which recordings the montage plays
 * at all. Pure functions over `MontagePreview` (`packages/media/src/montage-preview.ts`).
 */
import type { MontagePreview, MontagePreviewMedia, MontagePreviewShot } from "../../shared/api.ts";

/**
 * Which shot runs at a position of the montage.
 *
 * @param shots The shots in their order, without gaps between them (`MontagePreview.shots`).
 * @param montageMs Position in the montage, in ms from its start.
 * @returns The index in `shots`: the first before the start, the last after the end; -1 without shots.
 */
export const findShotIndexAt = (shots: readonly MontagePreviewShot[], montageMs: number): number =>
  shots.length === 0
    ? -1
    : Math.max(
        0,
        shots.findLastIndex((shot) => shot.fromMontageMs <= montageMs),
      );

/**
 * The recordings a montage plays, by source id, in the order they first appear; each as it stands in the first shot it
 * runs in.
 */
export function getMontagePreviewMediaBySourceId(montagePreview: MontagePreview): Map<string, MontagePreviewMedia> {
  const montagePreviewMediaBySourceId = new Map<string, MontagePreviewMedia>();
  for (const { videos, audios } of montagePreview.shots)
    for (const montagePreviewMedia of [...videos, ...audios])
      if (!montagePreviewMediaBySourceId.has(montagePreviewMedia.sourceId))
        montagePreviewMediaBySourceId.set(montagePreviewMedia.sourceId, montagePreviewMedia);
  return montagePreviewMediaBySourceId;
}
