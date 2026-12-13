import { useState, type KeyboardEvent, type PointerEvent } from "react";
import type { EpisodeRow } from "../../../shared/api.ts";
import { getPlainDateTimeMsAtShare, type AxisRange } from "./axis.ts";
import type { AxisView } from "./axisView.ts";
import {
  clampEdgePlainDateTimeMs,
  findEdgeStepDurationMs,
  getEdgePlainDateTimeMs,
  type EpisodeEdge,
} from "./episodes.ts";

/** What `useEdgeMove` needs to know about the episode and the axis it lies on. */
export interface EdgeMoveInput {
  episode: EpisodeRow;
  range: AxisRange;
  axisView: AxisView;
  /**
   * Called when a boundary was let go at a new place, with where it lay and where it lies now.
   *
   * @returns A promise that settles when the session's view has the new episodes (or the move failed).
   */
  onMoveEdge: (edge: EpisodeEdge, fromPlainDateTimeMs: number, toPlainDateTimeMs: number) => Promise<unknown>;
}

/** The handlers a grip at one end of an episode takes. */
export interface EdgeGripHandlers {
  onPointerDown: (event: PointerEvent<HTMLElement>) => void;
  onPointerMove: (event: PointerEvent<HTMLElement>) => void;
  onPointerUp: () => void;
  onPointerCancel: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
}

/** A boundary on its way: which one, and where it is right now. */
interface MovingEdge {
  edge: EpisodeEdge;
  plainDateTimeMs: number;
}

/**
 * Moving the boundaries of one episode by its grips: dragging a grip moves its boundary, as do ← and → on it (ten
 * seconds, with Shift a minute); Esc while dragging puts it back. The episode follows the grip at once and keeps the
 * new place until the session's view has it.
 *
 * @returns The episode as it is to be shown right now, whether a boundary is on its way, and the handlers for the
 *   grip of an edge.
 */
// long-function: one gesture from press to release; its handlers share the boundary on its way
export function useEdgeMove({ episode, range, axisView, onMoveEdge }: EdgeMoveInput) {
  const [movingEdge, setMovingEdge] = useState<MovingEdge | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const moveEdge = (edge: EpisodeEdge, askedPlainDateTimeMs: number) => {
    const fromPlainDateTimeMs = getEdgePlainDateTimeMs(episode, edge);
    const toPlainDateTimeMs = clampEdgePlainDateTimeMs(episode, edge, askedPlainDateTimeMs, range);
    if (toPlainDateTimeMs === fromPlainDateTimeMs) return setMovingEdge(null);
    setMovingEdge({ edge, plainDateTimeMs: toPlainDateTimeMs });
    void onMoveEdge(edge, fromPlainDateTimeMs, toPlainDateTimeMs).finally(() => setMovingEdge(null));
  };
  const cancelDrag = () => {
    setIsDragging(false);
    setMovingEdge(null);
  };
  const getGripProps = (edge: EpisodeEdge): EdgeGripHandlers => ({
    onPointerDown: (event) => {
      if (event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      setIsDragging(true);
      setMovingEdge({ edge, plainDateTimeMs: getEdgePlainDateTimeMs(episode, edge) });
    },
    onPointerMove: (event) => {
      const share = isDragging ? axisView.getShareAtClientX(event.clientX) : null;
      if (share === null) return;
      const askedPlainDateTimeMs = getPlainDateTimeMsAtShare(range, share);
      setMovingEdge({ edge, plainDateTimeMs: clampEdgePlainDateTimeMs(episode, edge, askedPlainDateTimeMs, range) });
    },
    onPointerUp: () => {
      if (!isDragging || !movingEdge) return;
      setIsDragging(false);
      moveEdge(edge, movingEdge.plainDateTimeMs);
    },
    onPointerCancel: cancelDrag,
    onKeyDown: (event) => {
      if (event.key === "Escape" && isDragging) return cancelDrag();
      const stepDurationMs = findEdgeStepDurationMs(event.key, event.shiftKey);
      if (stepDurationMs === null) return;
      event.preventDefault();
      moveEdge(edge, getEdgePlainDateTimeMs(episode, edge) + stepDurationMs);
    },
  });
  const shownEpisode: EpisodeRow = {
    ...episode,
    ...(movingEdge?.edge === "start" && { startPlainDateTimeMs: movingEdge.plainDateTimeMs }),
    ...(movingEdge?.edge === "end" && { endPlainDateTimeMs: movingEdge.plainDateTimeMs }),
  };
  return { shownEpisode, isMoving: movingEdge !== null, getGripProps };
}
