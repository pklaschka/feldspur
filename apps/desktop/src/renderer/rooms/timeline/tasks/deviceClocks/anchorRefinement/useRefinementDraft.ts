import { toMilliseconds } from "@feldspur/core/time";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { AutomaticAlignmentResult } from "../../../../../../shared/api/index.ts";
import { playback, usePlatform, type Platform } from "../../../../../platform/index.ts";
import {
  clampRefinementOffsetMs,
  getAnchorRefinementAtPlace,
  getRefinedDeviceClockMediaMs,
} from "./anchorRefinement.ts";
import { clampAnchorPlaceOffsetMs, findAnchorPlaceLimits } from "./anchorPlace.ts";
import {
  getDraftMovedByHand,
  getDraftWithMatch,
  getDraftWithPlace,
  UNCHANGED_REFINEMENT_DRAFT,
  type RefinementDraft,
} from "./refinementDraft.ts";
import type { AnchorRefinement } from "../../../model/index.ts";

/** What “Automatisch ausrichten” asks the main process: both points, and how far to look around the moved one. */
type AutomaticAlignmentRequest = Parameters<Platform["findAutomaticAlignment"]>[0];

/** By this key others can ask whether “Automatisch ausrichten” is looking at the moment. */
export const AUTOMATIC_ALIGNMENT_MUTATION_KEY = ["findAutomaticAlignment"];

/** “Automatisch ausrichten” looks at least this far to both sides of where the waveform lies. */
const SMALLEST_SEARCH_DURATION_MS = toMilliseconds({ milliseconds: 250 });

/**
 * The place counts as chosen once it has stayed the same for this long. Every place wants several runs of ffmpeg for
 * its waveforms, which the places one only drags past are not worth.
 */
const PLACE_SETTLING_DURATION_MS = toMilliseconds({ milliseconds: 200 });

/**
 * What fine alignment changes on an anchor: the place it ties, chosen on the strip, and how far the outline is moved
 * there, by hand or by “Automatisch ausrichten”, which asks the main process for the nearest match around where the
 * waveform lies, at least a quarter of a second and at most half the view to each side. A move by hand keeps the point
 * under the line inside its recording, a place lies where both recordings run. A match that comes back after either
 * has changed in the meantime is dropped, as it was looked for elsewhere. Another place stops what “Anhören” plays:
 * that sounds at the old one. Where the anchor itself is stored anew in the meantime, the changes start over.
 *
 * @returns `draft`: the changes so far; `refinementAtPlace`: the anchor at the chosen place, the outline unmoved;
 *   `isPlaceSettled`: whether the place has stayed the same for a moment; `choosePlace`, `moveWaveform`: changes by
 *   hand; `moveToExactPlace`: puts a chosen place exactly where it was meant, unless another was chosen meanwhile;
 *   `isAligning`, `alignAutomatically`: “Automatisch ausrichten”, which does nothing while it is already looking.
 */
export function useRefinementDraft(
  anchorRefinement: AnchorRefinement,
  visibleDurationMs: number,
  onError: (error: unknown) => void,
) {
  const [draft, setDraft] = useState<RefinementDraft>(UNCHANGED_REFINEMENT_DRAFT);
  // The changes count from the anchor as it is stored: once “Rückgängig” moves that, they would mean something else.
  const storedPointsKey = `${anchorRefinement.referencePoint.atMediaMs} ${anchorRefinement.deviceClockPoint.atMediaMs}`;
  const [draftedPointsKey, setDraftedPointsKey] = useState(storedPointsKey);
  if (draftedPointsKey !== storedPointsKey) {
    setDraftedPointsKey(storedPointsKey);
    setDraft(UNCHANGED_REFINEMENT_DRAFT);
  }
  const { anchorPlaceOffsetMs, refinementOffsetMs } = draft;
  const refinementAtPlace = getAnchorRefinementAtPlace(anchorRefinement, anchorPlaceOffsetMs);

  const choosePlace = (nextPlaceOffsetMs: number) => {
    const anchorPlaceLimits = findAnchorPlaceLimits(anchorRefinement, refinementOffsetMs);
    if (!anchorPlaceLimits) return;
    const clampedPlaceOffsetMs = clampAnchorPlaceOffsetMs(anchorPlaceLimits, nextPlaceOffsetMs);
    if (clampedPlaceOffsetMs === anchorPlaceOffsetMs) return;
    playback.pause();
    setDraft(getDraftWithPlace(draft, clampedPlaceOffsetMs));
  };
  // With the draft as it is by then: the exact place comes later than the event that asked for it.
  const moveToExactPlace = (chosenPlaceOffsetMs: number, exactPlaceOffsetMs: number) =>
    setDraft((currentDraft) => {
      const anchorPlaceLimits = findAnchorPlaceLimits(anchorRefinement, currentDraft.refinementOffsetMs);
      if (!anchorPlaceLimits || currentDraft.anchorPlaceOffsetMs !== chosenPlaceOffsetMs) return currentDraft;
      return getDraftWithPlace(currentDraft, clampAnchorPlaceOffsetMs(anchorPlaceLimits, exactPlaceOffsetMs));
    });
  const moveWaveform = (nextRefinementOffsetMs: number) => {
    const clampedRefinementOffsetMs = clampRefinementOffsetMs(refinementAtPlace, nextRefinementOffsetMs);
    if (clampedRefinementOffsetMs === refinementOffsetMs) return;
    setDraft(getDraftMovedByHand(draft, clampedRefinementOffsetMs));
  };

  const alignment = useAutomaticAlignment(refinementAtPlace, refinementOffsetMs, visibleDurationMs, {
    onAligned: (automaticAlignmentResult) =>
      setDraft(getDraftWithMatch(draft, refinementAtPlace, automaticAlignmentResult)),
    onError,
  });

  return {
    draft,
    refinementAtPlace,
    isPlaceSettled: useIsSettled(anchorPlaceOffsetMs),
    choosePlace,
    moveToExactPlace,
    moveWaveform,
    ...alignment,
  };
}

/**
 * “Automatisch ausrichten”: asks the main process for the nearest match around where the waveform lies.
 *
 * @param refinementAtPlace The anchor at the chosen place, the outline unmoved.
 * @param handlers.onAligned Called with the match, or `null` when there is none; not when the place or the outline has
 *   changed in the meantime.
 */
function useAutomaticAlignment(
  refinementAtPlace: AnchorRefinement,
  refinementOffsetMs: number,
  visibleDurationMs: number,
  handlers: {
    onAligned: (automaticAlignmentResult: AutomaticAlignmentResult | null) => void;
    onError: (error: unknown) => void;
  },
) {
  const platform = usePlatform();
  const { referencePoint, deviceClockPoint } = refinementAtPlace;
  // Whole ms, as the main process compares the recordings on a grid of them.
  const refinedDeviceClockMediaMs = Math.round(getRefinedDeviceClockMediaMs(refinementAtPlace, refinementOffsetMs));
  const automaticAlignmentMutation = useMutation({
    mutationKey: AUTOMATIC_ALIGNMENT_MUTATION_KEY,
    mutationFn: (automaticAlignmentRequest: AutomaticAlignmentRequest) =>
      platform.findAutomaticAlignment(automaticAlignmentRequest),
    onSuccess: (automaticAlignmentResult, automaticAlignmentRequest) => {
      const isStillThere =
        automaticAlignmentRequest.positionInAMediaMs === referencePoint.atMediaMs &&
        automaticAlignmentRequest.positionInBMediaMs === refinedDeviceClockMediaMs;
      if (isStillThere) handlers.onAligned(automaticAlignmentResult);
    },
    onError: handlers.onError,
  });
  const alignAutomatically = () => {
    if (automaticAlignmentMutation.isPending) return;
    automaticAlignmentMutation.mutate({
      aSourceId: referencePoint.source.id,
      positionInAMediaMs: referencePoint.atMediaMs,
      bSourceId: deviceClockPoint.source.id,
      positionInBMediaMs: refinedDeviceClockMediaMs,
      searchDurationMs: Math.max(SMALLEST_SEARCH_DURATION_MS, visibleDurationMs / 2),
    });
  };
  return { isAligning: automaticAlignmentMutation.isPending, alignAutomatically };
}

/** Whether the place has stayed the same for a moment (`PLACE_SETTLING_DURATION_MS`); true at the start. */
function useIsSettled(anchorPlaceOffsetMs: number): boolean {
  const [settledPlaceOffsetMs, setSettledPlaceOffsetMs] = useState(anchorPlaceOffsetMs);
  // Syncs the settled place with a timer, which every further change of the place starts anew.
  useEffect(() => {
    const settlingTimer = setTimeout(() => setSettledPlaceOffsetMs(anchorPlaceOffsetMs), PLACE_SETTLING_DURATION_MS);
    return () => clearTimeout(settlingTimer);
  }, [anchorPlaceOffsetMs]);
  return settledPlaceOffsetMs === anchorPlaceOffsetMs;
}
