/**
 * The peaks a waveform of fine alignment is made of, loaded in tiles (`getWaveformTileRanges`): the picture draws them
 * (`WaveformPicture`), its caption says when they cannot be had (`AnchorRefinementWaveforms`).
 */
import type { Peaks } from "@feldspur/core/waveform";
import { useQueries } from "@tanstack/react-query";
import { useState } from "react";
import { getWaveformPeaksQuery, usePlatform, type Platform } from "../../../../../../platform/index.ts";
import type { AnchorPoint } from "../../../../anchorPoints.ts";
import { getTilePeakCount, getWaveformTileRanges, overlapsMediaRange, type MediaRange } from "./waveformTiles.ts";

/** The part of a waveform that is in view. */
interface WaveformView {
  /** The point under the middle line. */
  middleLineMediaMs: number;
  visibleDurationMs: number;
  /** How many device pixels wide the visible stretch is. */
  visibleColumnCount: number;
}

/**
 * Loads the peaks around a point, fine enough for a column per device pixel.
 *
 * @returns The loaded tiles in the order of the file. While a tile that is in view still loads (another view was
 *   chosen, or the waveform was dragged far), what was shown last, so the waveform does not blink away: peaks say
 *   where they lie, whatever view they were loaded for.
 */
export function useWaveformTiles(
  source: AnchorPoint["source"],
  view: WaveformView & { isLoadingHeld: boolean },
): Peaks[] {
  const { isLoadingHeld } = view;
  const platform = usePlatform();
  const [shownTiles, setShownTiles] = useState<Peaks[]>([]);
  const tileQueries = getTileQueries(platform, source, view);
  const isViewLoaded = useQueries({
    queries: tileQueries
      .filter(({ isInView }) => isInView)
      // What is loaded already still counts.
      .map(({ tileQuery }) => ({ ...tileQuery, enabled: !isLoadingHeld })),
    combine: (tileResults) => tileResults.every((tileResult) => !tileResult.isPending),
  });
  const loadedTiles = useQueries({
    // What is out of sight waits for what is in view: every tile is a run of ffmpeg, and both waveforms load at once.
    queries: tileQueries.map(({ tileQuery, isInView }) => ({
      ...tileQuery,
      enabled: !isLoadingHeld && (isViewLoaded || isInView),
    })),
    // React Query keeps the result the same as long as the tiles in it are.
    combine: (tileResults) => tileResults.flatMap((tileResult) => tileResult.data ?? []),
  });
  if (isViewLoaded && loadedTiles !== shownTiles) setShownTiles(loadedTiles);
  return isViewLoaded ? loadedTiles : shownTiles;
}

/**
 * Whether a part of the waveform that is in view could not be computed, for example because the file was moved or its
 * drive is gone: the picture then stays empty there. Loads nothing itself, it only looks at what `useWaveformTiles`
 * loaded for the same view.
 */
export function useIsWaveformMissing(source: AnchorPoint["source"], view: WaveformView): boolean {
  const platform = usePlatform();
  return useQueries({
    queries: getTileQueries(platform, source, view)
      .filter(({ isInView }) => isInView)
      .map(({ tileQuery }) => ({ ...tileQuery, enabled: false })),
    combine: (tileResults) => tileResults.some((tileResult) => tileResult.isError),
  });
}

/** The query of every tile around the point, in the order of the file, and whether any of the tile is in view. */
function getTileQueries(platform: Platform, source: AnchorPoint["source"], view: WaveformView) {
  const { middleLineMediaMs, visibleDurationMs, visibleColumnCount } = view;
  const visibleMediaRange: MediaRange = {
    fromMediaMs: middleLineMediaMs - visibleDurationMs / 2,
    toMediaMs: middleLineMediaMs + visibleDurationMs / 2,
  };
  const bucketCount = getTilePeakCount(visibleColumnCount);
  return getWaveformTileRanges(middleLineMediaMs, visibleDurationMs, source.durationMs).map((tileRange) => ({
    tileQuery: getWaveformPeaksQuery(platform, source.id, { ...tileRange, bucketCount }),
    isInView: overlapsMediaRange(tileRange, visibleMediaRange),
  }));
}
