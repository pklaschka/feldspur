/**
 * The episode track without React: where the boundary of an episode may go, and how far a key moves it.
 *
 * Times: `…PlainDateTimeMs` are points on the time axis, `…DurationMs` lengths, both in milliseconds
 * (`packages/core/README.md`).
 */
import { toMilliseconds } from "@feldspur/core/time";
import { EPISODE_EDGE_FIELDS, type EpisodeEdge, type EpisodeView } from "../../../../../shared/api/index.ts";
import type { AxisRange } from "../../../../model/index.ts";

/** A boundary on its way: which one, and where it is right now. */
export interface MovingEdge {
  edge: EpisodeEdge;
  plainDateTimeMs: number;
}

/** An arrow key moves a boundary this far; with Shift, `EDGE_LARGE_STEP_DURATION_MS`. */
export const EDGE_STEP_DURATION_MS = toMilliseconds({ seconds: 10 });
/** An arrow key with Shift moves a boundary this far. */
export const EDGE_LARGE_STEP_DURATION_MS = toMilliseconds({ minutes: 1 });
/** However far a boundary is pulled inward, this much of the episode stays. */
const SHORTEST_EPISODE_DURATION_MS = toMilliseconds({ seconds: 1 });

/** Which way each arrow key moves a boundary along the axis. */
const DIRECTION_BY_KEY: Readonly<Record<string, 1 | -1>> = { ArrowLeft: -1, ArrowRight: 1 };

/** The point on the axis at which one boundary of an episode lies. */
export function getEdgePlainDateTimeMs(episode: EpisodeView, edge: EpisodeEdge): number {
  return episode[EPISODE_EDGE_FIELDS[edge]];
}

/**
 * Keeps a boundary where it may lie: on the axis, and on its own side of the episode's other boundary.
 *
 * @param plainDateTimeMs Where the boundary is asked to go.
 * @returns The nearest point it may go to.
 */
export function clampEdgePlainDateTimeMs(
  episode: EpisodeView,
  edge: EpisodeEdge,
  plainDateTimeMs: number,
  axisRange: AxisRange,
): number {
  if (edge === "start") {
    const latestPlainDateTimeMs = episode.endPlainDateTimeMs - SHORTEST_EPISODE_DURATION_MS;
    return Math.max(axisRange.startPlainDateTimeMs, Math.min(plainDateTimeMs, latestPlainDateTimeMs));
  }
  const earliestPlainDateTimeMs = episode.startPlainDateTimeMs + SHORTEST_EPISODE_DURATION_MS;
  return Math.min(axisRange.endPlainDateTimeMs, Math.max(plainDateTimeMs, earliestPlainDateTimeMs));
}

/**
 * How far a key moves a boundary: ← and → by ten seconds, with Shift by a minute.
 *
 * @returns The signed length, or `null` for a key that moves nothing.
 */
export function findEdgeStepDurationMs(key: string, isShiftHeld: boolean): number | null {
  const direction = DIRECTION_BY_KEY[key];
  if (!direction) return null;
  return direction * (isShiftHeld ? EDGE_LARGE_STEP_DURATION_MS : EDGE_STEP_DURATION_MS);
}

/** The episode as it is to be shown: with the boundary on its way at its new place. */
export function getShownEpisode(episode: EpisodeView, movingEdge: MovingEdge | null): EpisodeView {
  return {
    ...episode,
    ...(movingEdge?.edge === "start" && { startPlainDateTimeMs: movingEdge.plainDateTimeMs }),
    ...(movingEdge?.edge === "end" && { endPlainDateTimeMs: movingEdge.plainDateTimeMs }),
  };
}
