/**
 * What the montage plays at one of its positions: which originals run as picture, which only as sound, and where in
 * each file. Pure; `MontagePreviewPlayer` leads its media elements after it.
 */
import { MAX_TILES } from "@feldspur/media/layout";
import type { MontagePreview, MontagePreviewMedia } from "../../../../../shared/api.ts";
import { findShotIndexAt } from "../../../../montage/index.ts";

/** An original running at a moment of the montage. */
export interface RunningOriginal {
  sourceId: string;
  fileName: string;
  /** Position in the original file, in ms. */
  atMediaMs: number;
}

/** What runs at one position of the montage. */
export interface MontageMoment {
  /** Index of the shot in `MontagePreview.shots`; -1 in a montage without shots. */
  shotIndex: number;
  /** The videos in the order of their cells (`getVideoTiles`), at most `MAX_TILES`. Each sounds from its own cell. */
  videos: RunningOriginal[];
  /**
   * The audio sources that do not run as a video already, main source first. All of them, as in the mix of the montage video: a
   * fifth video has no cell, but it is heard.
   */
  sounds: RunningOriginal[];
}

/**
 * What the montage plays at a position.
 *
 * @param montageMs Position in the montage in ms from its start; before the start the first shot counts, after the
 *   end the last.
 */
export function getMontageMomentAt(montagePreview: MontagePreview, montageMs: number): MontageMoment {
  const shotIndex = findShotIndexAt(montagePreview.shots, montageMs);
  const montagePreviewShot = montagePreview.shots[shotIndex];
  if (!montagePreviewShot) return { shotIndex: -1, videos: [], sounds: [] };
  const shotOffsetDurationMs = Math.max(0, montageMs - montagePreviewShot.fromMontageMs);
  const toRunningOriginal = (montagePreviewMedia: MontagePreviewMedia): RunningOriginal => ({
    sourceId: montagePreviewMedia.sourceId,
    fileName: montagePreviewMedia.fileName,
    atMediaMs: montagePreviewMedia.fromMediaMs + shotOffsetDurationMs,
  });
  const videos = montagePreviewShot.videos.slice(0, MAX_TILES);
  const videoSourceIds = new Set(videos.map((video) => video.sourceId));
  return {
    shotIndex,
    videos: videos.map(toRunningOriginal),
    sounds: montagePreviewShot.audios.filter((audio) => !videoSourceIds.has(audio.sourceId)).map(toRunningOriginal),
  };
}
