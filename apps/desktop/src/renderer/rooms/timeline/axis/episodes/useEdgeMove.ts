import { useState, type KeyboardEvent, type PointerEvent } from "react";
import type { EpisodeView } from "../../../../../shared/api/index.ts";
import { getPlainDateTimeMsAtAxisFraction, type AxisRange } from "../../../../session/index.ts";
import type { TimelineViewport } from "../timelineViewport.ts";
import { clampEdgePlainDateTimeMs, findEdgeStepDurationMs, getEdgePlainDateTimeMs } from "./episodes.ts";
import type { EpisodeEdge } from "../../../../../shared/api/index.ts";

/** What `useEdgeMove` needs to know about the episode and the axis it lies on. */
export interface EdgeMoveInput {
  episode: EpisodeView;
  axisRange: AxisRange;
  viewport: TimelineViewport;
  /**
   * Called when a boundary was let go at a new place, with where it lay and where it lies now.
   *
   * @returns A promise that settles when the session's view has the new episodes, or when the move failed. It never
   *   rejects: the caller shows a failed move itself (`EpisodeTrack` with an error toast).
   */
  onMoveEdge: (edge: EpisodeEdge, fromPlainDateTimeMs: number, toPlainDateTimeMs: number) => Promise<unknown>;
}

/** The handlers a grip at one end of an episode takes. */
export interface EdgeGripHandlers {
  onPointerDown: (event: PointerEvent<HTMLElement>) => void;
  onPointerMove: (event: PointerEvent<HTMLElement>) => void;
  onPointerUp: (event: PointerEvent<HTMLElement>) => void;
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
export function useEdgeMove({ episode, axisRange, viewport, onMoveEdge }: EdgeMoveInput) {
  const [movingEdge, setMovingEdge] = useState<MovingEdge | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const shownEpisode = getShownEpisode(episode, movingEdge);
  const getAskedPlainDateTimeMs = (clientX: number) => {
    const axisFraction = viewport.getAxisFractionAtClientX(clientX);
    return axisFraction === null ? null : getPlainDateTimeMsAtAxisFraction(axisRange, axisFraction);
  };
  const moveEdge = (edge: EpisodeEdge, askedPlainDateTimeMs: number) => {
    // From where the view has the boundary: the main process adds or removes the stretch in between.
    const fromPlainDateTimeMs = getEdgePlainDateTimeMs(episode, edge);
    const toPlainDateTimeMs = clampEdgePlainDateTimeMs(episode, edge, askedPlainDateTimeMs, axisRange);
    if (toPlainDateTimeMs === fromPlainDateTimeMs) return setMovingEdge(null);
    const sentEdge = { edge, plainDateTimeMs: toPlainDateTimeMs };
    setMovingEdge(sentEdge);
    // A later move (another key press) keeps its own place until its reply comes.
    void onMoveEdge(edge, fromPlainDateTimeMs, toPlainDateTimeMs).finally(() =>
      setMovingEdge((latestMovingEdge) => (latestMovingEdge === sentEdge ? null : latestMovingEdge)),
    );
  };
  const cancelDrag = () => {
    setIsDragging(false);
    setMovingEdge(null);
  };
  const getGripHandlers = (edge: EpisodeEdge): EdgeGripHandlers => ({
    onPointerDown: (event) => {
      if (event.button !== 0) return;
      // Released anywhere, even outside the window, the grip is still told.
      event.currentTarget.setPointerCapture(event.pointerId);
      setIsDragging(true);
      setMovingEdge({ edge, plainDateTimeMs: getEdgePlainDateTimeMs(shownEpisode, edge) });
    },
    onPointerMove: (event) => {
      const askedPlainDateTimeMs = isDragging ? getAskedPlainDateTimeMs(event.clientX) : null;
      if (askedPlainDateTimeMs === null) return;
      setMovingEdge({
        edge,
        plainDateTimeMs: clampEdgePlainDateTimeMs(episode, edge, askedPlainDateTimeMs, axisRange),
      });
    },
    // Where the pointer is let go, not where the last move was drawn: that render may not have happened yet.
    onPointerUp: (event) => {
      if (!isDragging) return;
      setIsDragging(false);
      const askedPlainDateTimeMs = getAskedPlainDateTimeMs(event.clientX) ?? movingEdge?.plainDateTimeMs;
      if (askedPlainDateTimeMs === undefined) return setMovingEdge(null);
      moveEdge(edge, askedPlainDateTimeMs);
    },
    onPointerCancel: cancelDrag,
    onKeyDown: (event) => {
      if (event.key === "Escape" && isDragging) {
        event.preventDefault();
        return cancelDrag();
      }
      const stepDurationMs = findEdgeStepDurationMs(event.key, event.shiftKey);
      if (stepDurationMs === null || isDragging) return;
      event.preventDefault();
      // From where the grip is shown: quick presses add up before the view has the first.
      moveEdge(edge, getEdgePlainDateTimeMs(shownEpisode, edge) + stepDurationMs);
    },
  });
  return { shownEpisode, isMoving: movingEdge !== null, getGripHandlers };
}

/** The episode as it is to be shown: with the boundary on its way at its new place. */
function getShownEpisode(episode: EpisodeView, movingEdge: MovingEdge | null): EpisodeView {
  return {
    ...episode,
    ...(movingEdge?.edge === "start" && { startPlainDateTimeMs: movingEdge.plainDateTimeMs }),
    ...(movingEdge?.edge === "end" && { endPlainDateTimeMs: movingEdge.plainDateTimeMs }),
  };
}
