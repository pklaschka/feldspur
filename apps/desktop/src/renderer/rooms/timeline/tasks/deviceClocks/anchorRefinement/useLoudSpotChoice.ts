import { useQueryClient } from "@tanstack/react-query";
import { getWaveformPeaksQuery, usePlatform } from "../../../../../platform/index.ts";
import { getLoudSpotPeakPlaceOffsetMs, type LoudSpot, PEAK_BUCKET_COUNT } from "../../../model/index.ts";
import { AUTOMATIC_ALIGNMENT_MUTATION_KEY, type useRefinementDraft } from "./useRefinementDraft.ts";

/**
 * Chooses a loud spot as the place the anchor ties, in two steps: at once where the envelope has it, then exactly at
 * its peak, as soon as that is read from the file. The second step is left out when another place was chosen meanwhile,
 * when “Automatisch ausrichten” already looks at the first one (its match would be dropped at another), and when the
 * file cannot be read.
 *
 * @returns Takes the loud spot to choose.
 */
export function useLoudSpotChoice(
  refinement: Pick<ReturnType<typeof useRefinementDraft>, "choosePlace" | "moveToExactPlace">,
): (loudSpot: LoudSpot) => void {
  const { choosePlace, moveToExactPlace } = refinement;
  const platform = usePlatform();
  const queryClient = useQueryClient();
  return (loudSpot) => {
    const { sourceId, fromMediaMs, toMediaMs, placeOffsetMs } = loudSpot;
    choosePlace(placeOffsetMs);
    const peaksQuery = getWaveformPeaksQuery(platform, sourceId, {
      fromMediaMs,
      toMediaMs,
      bucketCount: PEAK_BUCKET_COUNT,
    });
    void queryClient.fetchQuery(peaksQuery).then(
      (peaks) => {
        const isAligning = queryClient.isMutating({ mutationKey: AUTOMATIC_ALIGNMENT_MUTATION_KEY }) > 0;
        if (!isAligning) moveToExactPlace(placeOffsetMs, getLoudSpotPeakPlaceOffsetMs(loudSpot, peaks));
      },
      // The place stays where the envelope has it; that the file cannot be read, the waveforms say.
      () => {},
    );
  };
}
