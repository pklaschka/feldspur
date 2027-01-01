/** Two recordings that sound together, one in each ear, around a moment both hold (“Zur Kontrolle anhören”). */
import type { AppliedVolume } from "@feldspur/core/volume";
import type { StoredAnchorPoint } from "./anchorPoints.ts";
import { toMilliseconds } from "@feldspur/core/time";
import type { SessionView, SourceView } from "../../../../shared/api/index.ts";
import { getAppliedVolumeOfSource, isPlacementUncertain } from "../../../model/index.ts";

/** One of the two recordings that sound together. */
export interface StereoPairSide {
  sourceId: string;
  /** Short name of the file, such as “A-01”. */
  label: string;
  deviceLabel: string;
  /** Whether the file has a picture to show while it sounds. */
  isVideo: boolean;
  /** Whether Feldspur only assumes where the file lies on the time axis (`isPlacementUncertain`). */
  isPlacementUncertain: boolean;
  /** Where in the file listening starts, in ms from its start. */
  startMediaMs: number;
  /** Start of the file on the time axis; `null` while it has no position. */
  startPlainDateTimeMs: number | null;
  /** What is done to its sound while it plays, as in the montage video; `null`: it sounds as in the file. */
  appliedVolume: AppliedVolume | null;
}

/**
 * The two recordings of a suggestion or an anchor: the one the clock is measured against, and the one whose clock is
 * (or would be) synced.
 */
export interface StereoPair {
  /** Sounds in the left ear. */
  left: StereoPairSide;
  /** Sounds in the right ear. */
  right: StereoPairSide;
}

/**
 * The two points a stereo pair is made from: one moment, named by a point in each of two files, as a suggestion and
 * a set anchor both have it.
 */
export interface StereoPairPoints {
  /** The point in the file that sounds in the left ear. */
  left: StoredAnchorPoint;
  /** The point in the file that sounds in the right ear. */
  right: StoredAnchorPoint;
}

/** Listening starts this long before the moment that is named in both files, as far as both files reach back. */
const LEAD_IN_DURATION_MS = toMilliseconds({ seconds: 5 });

/**
 * The two recordings to listen to for a moment that is named in both, each from the same span before that moment.
 *
 * @returns `null` when one of the two files is not in the session any more.
 */
export function getStereoPair(
  { left, right }: StereoPairPoints,
  sessionView: Pick<SessionView, "sources">,
): StereoPair | null {
  const leftSource = sessionView.sources.find((source) => source.id === left.sourceId);
  const rightSource = sessionView.sources.find((source) => source.id === right.sourceId);
  if (!leftSource || !rightSource) return null;
  const leadInDurationMs = Math.min(LEAD_IN_DURATION_MS, left.atMediaMs, right.atMediaMs);
  return {
    left: getStereoPairSide(leftSource, left.atMediaMs - leadInDurationMs),
    right: getStereoPairSide(rightSource, right.atMediaMs - leadInDurationMs),
  };
}

/**
 * A recording as one side of a stereo pair.
 *
 * @param startMediaMs Where in the file listening starts, in ms from its start.
 */
export function getStereoPairSide(source: SourceView, startMediaMs: number): StereoPairSide {
  return {
    sourceId: source.id,
    label: source.label,
    deviceLabel: source.deviceLabel,
    isVideo: source.sourceKind === "video",
    isPlacementUncertain: isPlacementUncertain(source),
    startMediaMs,
    startPlainDateTimeMs: source.startPlainDateTimeMs,
    appliedVolume: getAppliedVolumeOfSource(source),
  };
}
