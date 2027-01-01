/**
 * What fine alignment has changed so far and “Übernehmen” would store: the place the anchor ties, how far the outline
 * is moved there, how sure that move is, and what was done last, which the result column speaks of. Every step makes a
 * new draft from the last one.
 */
import type { AutomaticAlignmentResult } from "../../../../../shared/api/index.ts";
import { CLEAR_DISTINCTNESS, isWaveformMoved, REFINED_UNCERTAINTY_MS } from "./refinementOffset.ts";
import type { AnchorRefinement } from "./anchorRefinement.ts";

/** The changes to an anchor that are not stored yet. */
export interface RefinementDraft {
  /** How far the place is after the one the anchor ties now, in both recordings; whole ms. */
  anchorPlaceOffsetMs: number;
  /** How far the outline is moved, in ms and fractions of them. */
  refinementOffsetMs: number;
  /** What the outline's move is based on; `unmoved` when it is where it was and nothing confirmed that. */
  refinementOffsetBasis: RefinementOffsetBasis;
  lastRefinementStep: RefinementStep;
}

/** What the move of the outline rests on, each with whether the anchor then counts as finely aligned. */
export const REFINEMENT_OFFSET_BASES = {
  /** The outline is where the anchor had it: the anchor stays as exact as it was. */
  unmoved: { isFinelyAligned: false },
  /** Laid by hand: whoever does that sees the edges meet. */
  byHand: { isFinelyAligned: true },
  /** “Automatisch ausrichten” found one place that fits clearly better than any other. */
  clearMatch: { isFinelyAligned: true },
  /** It found several places that fit about as well, so the move may be wrong. */
  ambiguousMatch: { isFinelyAligned: false },
} as const satisfies Record<string, { isFinelyAligned: boolean }>;

/** What the move of the outline rests on: a key of `REFINEMENT_OFFSET_BASES`. */
type RefinementOffsetBasis = keyof typeof REFINEMENT_OFFSET_BASES;

/**
 * What was done last in fine alignment, each with when the result column then points to the strip, on which a clearer
 * place can be chosen: always, or where a recording starts or ends in view.
 */
export const REFINEMENT_STEPS = {
  /** Nothing yet, or everything was taken back. */
  none: { suggestsOtherPlace: false, suggestsOtherPlaceAtRecordingEdge: true },
  /** Another place was chosen: whoever did that knows the strip. */
  placeChosen: { suggestsOtherPlace: false, suggestsOtherPlaceAtRecordingEdge: false },
  /** The outline was moved by hand. */
  waveformMoved: { suggestsOtherPlace: false, suggestsOtherPlaceAtRecordingEdge: true },
  /** “Automatisch ausrichten” was sure of its match. */
  clearMatchFound: { suggestsOtherPlace: false, suggestsOtherPlaceAtRecordingEdge: false },
  /** It found several places that fit about as well. */
  ambiguousMatchFound: { suggestsOtherPlace: true, suggestsOtherPlaceAtRecordingEdge: true },
  /** It found none. */
  noMatchFound: { suggestsOtherPlace: true, suggestsOtherPlaceAtRecordingEdge: true },
} as const satisfies Record<string, { suggestsOtherPlace: boolean; suggestsOtherPlaceAtRecordingEdge: boolean }>;

/** What was done last in fine alignment: a key of `REFINEMENT_STEPS`. */
type RefinementStep = keyof typeof REFINEMENT_STEPS;

/** The draft as fine alignment opens. */
export const UNCHANGED_REFINEMENT_DRAFT: RefinementDraft = {
  anchorPlaceOffsetMs: 0,
  refinementOffsetMs: 0,
  refinementOffsetBasis: "unmoved",
  lastRefinementStep: "none",
};

/** The draft with another place; the offset between the recordings stays the same. */
export function getDraftWithPlace(draft: RefinementDraft, anchorPlaceOffsetMs: number): RefinementDraft {
  const isMoved = isWaveformMoved(draft.refinementOffsetMs);
  const stepAtPreviousPlace = isMoved ? "waveformMoved" : "none";
  return {
    ...draft,
    anchorPlaceOffsetMs,
    // A match that left the outline where it was only says something about the place it was found at.
    refinementOffsetBasis: isMoved ? draft.refinementOffsetBasis : "unmoved",
    lastRefinementStep: anchorPlaceOffsetMs === 0 ? stepAtPreviousPlace : "placeChosen",
  };
}

/** The draft with the outline moved by hand. */
export function getDraftMovedByHand(draft: RefinementDraft, refinementOffsetMs: number): RefinementDraft {
  const isMoved = isWaveformMoved(refinementOffsetMs);
  const stepWithoutMove = draft.anchorPlaceOffsetMs === 0 ? "none" : "placeChosen";
  return {
    ...draft,
    refinementOffsetMs,
    refinementOffsetBasis: isMoved ? "byHand" : "unmoved",
    lastRefinementStep: isMoved ? "waveformMoved" : stepWithoutMove,
  };
}

/**
 * The draft with what “Automatisch ausrichten” came back with.
 *
 * @param refinement The anchor at the draft's place (`getAnchorRefinementAtPlace`), for which was searched.
 * @param automaticAlignmentResult `null` when nothing matched: the outline stays where it is.
 */
export function getDraftWithMatch(
  draft: RefinementDraft,
  refinement: AnchorRefinement,
  automaticAlignmentResult: AutomaticAlignmentResult | null,
): RefinementDraft {
  if (!automaticAlignmentResult) return { ...draft, lastRefinementStep: "noMatchFound" };
  const refinementOffsetMs = Math.round(
    automaticAlignmentResult.positionInBMediaMs - refinement.deviceClockPoint.atMediaMs,
  );
  if (automaticAlignmentResult.distinctness >= CLEAR_DISTINCTNESS)
    return {
      ...draft,
      refinementOffsetMs,
      refinementOffsetBasis: "clearMatch",
      lastRefinementStep: "clearMatchFound",
    };
  return {
    ...draft,
    refinementOffsetMs,
    refinementOffsetBasis: isWaveformMoved(refinementOffsetMs) ? "ambiguousMatch" : "unmoved",
    lastRefinementStep: "ambiguousMatchFound",
  };
}

/**
 * How exactly the anchor would hit the moment. Laid by hand or by a clear match: two hundredths of a second. Unmoved:
 * as before. After a match that is not clear, no more exactly than before, and off by the move at least, since either
 * place may be the right one.
 */
export function getDraftUncertaintyMs(
  { previousUncertaintyMs }: Pick<AnchorRefinement, "previousUncertaintyMs">,
  { refinementOffsetMs, refinementOffsetBasis }: RefinementDraft,
): number {
  if (REFINEMENT_OFFSET_BASES[refinementOffsetBasis].isFinelyAligned) return REFINED_UNCERTAINTY_MS;
  return Math.max(previousUncertaintyMs, Math.round(Math.abs(refinementOffsetMs)));
}

/** Whether the draft holds anything to store: another place, a moved outline, or an anchor that is now more exact. */
export function hasUnsavedAnchorChanges(refinement: AnchorRefinement, draft: RefinementDraft): boolean {
  return (
    draft.anchorPlaceOffsetMs !== 0 ||
    isWaveformMoved(draft.refinementOffsetMs) ||
    getDraftUncertaintyMs(refinement, draft) < refinement.previousUncertaintyMs
  );
}
