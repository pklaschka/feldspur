import { useEffect, useEffectEvent, type RefObject } from "react";
import type { TranscriptLineView } from "../../../../shared/api/index.ts";
import type { RecordingPlayer } from "../recordingPlayer/index.ts";
import { findTranscriptLineRow } from "./findTranscriptLineRow.ts";
import { findTranscriptLineAtPosition } from "../model/index.ts";

/**
 * Scrolls the list of lines to where the person looks: as it opens, to the line at the point of the playback, which is
 * then at the lower edge right above the row for new lines; and to each line just typed, wherever its time mark puts
 * it.
 *
 * @param lastCreatedTranscriptLineId Id of the line typed last while it is on its way into the project; `null` for
 *   none.
 */
export function useListScrollToTranscriptLines(
  listRef: RefObject<HTMLElement | null>,
  player: RecordingPlayer,
  transcriptLines: readonly TranscriptLineView[],
  lastCreatedTranscriptLineId: string | null,
): void {
  // Rolls the line at the point of the playback into view; not while it plays (`useActiveTranscriptLineFollowing` rolls
  // then) nor while the focus is in the list.
  const showTranscriptLineAtPosition = useEffectEvent((block: ScrollLogicalPosition) => {
    const list = listRef.current;
    const { isPlaying, positionMediaMs } = player.getSnapshot();
    if (!list || isPlaying || list.contains(document.activeElement)) return;
    const transcriptLineAtPosition = findTranscriptLineAtPosition(transcriptLines, positionMediaMs);
    if (transcriptLineAtPosition) findTranscriptLineRow(list, transcriptLineAtPosition.id)?.scrollIntoView({ block });
  });
  // Syncs the scroll position of the list with the point of the playback while it is paused: as the list opens, the
  // line there is put at the lower edge (one frame later, once an arrival has set the point); after that a jump (the
  // waveform, the minimap, a search hit) scrolls the line there into view.
  useEffect(() => {
    let shownPositionMediaMs = player.getSnapshot().positionMediaMs;
    const openingFrame = requestAnimationFrame(() => showTranscriptLineAtPosition("end"));
    const unsubscribe = player.subscribe(() => {
      const { positionMediaMs } = player.getSnapshot();
      if (positionMediaMs === shownPositionMediaMs) return;
      shownPositionMediaMs = positionMediaMs;
      showTranscriptLineAtPosition("nearest");
    });
    return () => {
      cancelAnimationFrame(openingFrame);
      unsubscribe();
    };
  }, [listRef, player]);
  // Syncs the scroll position of the list with the line typed last: one's own new line always rolls into view.
  useEffect(() => {
    if (lastCreatedTranscriptLineId !== null)
      findTranscriptLineRow(listRef.current, lastCreatedTranscriptLineId)?.scrollIntoView({ block: "nearest" });
  }, [listRef, lastCreatedTranscriptLineId]);
}
