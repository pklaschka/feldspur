import { useEffect } from "react";
import type { SourceView } from "../../../shared/api.ts";
import { applyVolume, getAppliedVolumeOfSource } from "../../platform/index.ts";

/**
 * Lets a player in the page sound with the volume that applies to its recording, as in the montage video and on the
 * time axis, and follows the setting when it changes. The player's element must carry `crossOrigin="anonymous"`.
 *
 * @param player The media element, `null` until it is there.
 * @param source The recording it plays.
 */
export function usePlayerVolume(player: HTMLMediaElement | null, source: Pick<SourceView, "volume">): void {
  const appliedVolume = getAppliedVolumeOfSource(source);
  const gainDb = appliedVolume?.gainDb;
  const compress = appliedVolume?.compress;
  // By value: every new view of the session brings a new object with the same numbers.
  useEffect(() => {
    if (player) applyVolume(player, gainDb === undefined || compress === undefined ? null : { gainDb, compress });
  }, [player, gainDb, compress]);
}
