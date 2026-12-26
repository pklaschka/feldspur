import type { PointerEvent } from "react";
import type { EpisodeView } from "../../../shared/api.ts";
import { Minimap, getMinimapMarks, type AxisRange } from "../../session/index.ts";
import { MinimapFrame } from "./MinimapFrame.tsx";
import { startMinimapFrameDrag } from "./minimapFrameDrag.ts";
import type { TimelineViewport } from "./timelineViewport.ts";
import type { Track } from "./tracks.ts";

/** Properties of `TimelineMinimap`. */
export interface TimelineMinimapProps {
  tracks: readonly Track[];
  axisRange: AxisRange;
  /** From when to when the session's content reaches, for the times in front of the strip. */
  contentRange: AxisRange;
  /** The session's episodes, each a stroke along the lower edge; `null`: the session forms none. */
  episodes: readonly EpisodeView[] | null;
  viewport: TimelineViewport;
  /** Id of the scrolling element of the tracks, which the frame moves. */
  timelineId: string;
}

/**
 * The minimap above the time axis: the strip with the whole session (`Minimap`), a thin bar per recording and a diamond
 * per photo, a stroke along the lower edge per episode, the hours as ticks and, in front, from when to when the session
 * reaches. A frame marks the part the tracks below show; dragging it, clicking beside it or the arrow keys on it scroll the tracks (it is their
 * scrollbar).
 */
export function TimelineMinimap(props: TimelineMinimapProps) {
  const { viewport } = props;
  const { bars, dots } = getMinimapMarksOfTracks(props.tracks);
  const onLinePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button === 0) startMinimapFrameDrag(event, viewport);
  };
  return (
    <Minimap
      fromPlainDateTimeMs={props.contentRange.startPlainDateTimeMs}
      toPlainDateTimeMs={props.contentRange.endPlainDateTimeMs}
      bars={bars}
      dots={dots}
      episodes={props.episodes ?? undefined}
      onLinePointerDown={onLinePointerDown}
    >
      <MinimapFrame axisRange={props.axisRange} viewport={viewport} timelineId={props.timelineId} />
    </Minimap>
  );
}

/** The marks of everything on the tracks but the diary entries, track by track from the top. */
function getMinimapMarksOfTracks(tracks: readonly Track[]) {
  return getMinimapMarks(
    tracks.flatMap((track) =>
      track.timelineItems.flatMap((timelineItem) => (timelineItem.kind === "diaryEntry" ? [] : [timelineItem.source])),
    ),
  );
}
