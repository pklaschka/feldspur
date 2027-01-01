import { useEffect } from "react";
import type { SourceView } from "../../../../../shared/api/index.ts";
import { applyVolume, releaseVolume } from "../../../../sound/index.ts";
import { getAppliedVolumeOfSource } from "../../../../model/index.ts";

/**
 * Lets a player in the page sound with the volume that applies to its recording, as in the montage video and on the
 * time axis, and follows the setting when it changes. As the player leaves the page, it leaves the audio graph too.
 * The player's element must carry `crossOrigin="anonymous"`.
 *
 * @param player The media element, `null` until it is there.
 * @param source The recording it plays.
 */
export function usePlayerVolume(player: HTMLMediaElement | null, source: Pick<SourceView, "volume">): void {
  const appliedVolume = getAppliedVolumeOfSource(source);
  const gainDb = appliedVolume?.gainDb;
  const isVolumeCompressed = appliedVolume?.isVolumeCompressed;
  // By value: every new view of the session brings a new object with the same numbers.
  useEffect(() => {
    if (player)
      applyVolume(
        player,
        gainDb === undefined || isVolumeCompressed === undefined ? null : { gainDb, isVolumeCompressed },
      );
  }, [player, gainDb, isVolumeCompressed]);
  // Not with the volume above: a changed setting would take the player out of the graph for a moment.
  useEffect(() => {
    if (!player) return;
    return () => releaseVolume(player);
  }, [player]);
}
