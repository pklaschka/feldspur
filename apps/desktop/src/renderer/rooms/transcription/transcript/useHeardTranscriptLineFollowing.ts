import { useEffect, useState, type RefObject } from "react";
import type { TranscriptLineView } from "../../../../shared/api.ts";
import type { RecordingPlayer } from "../recording/recordingPlayer.ts";
import { findTranscriptLineAtPosition } from "./transcriptLines.ts";
import { findTranscriptLineRow } from "./findTranscriptLineRow.ts";

/** Marks the row of the line heard right now, set while the recording plays. */
const HEARD_TRANSCRIPT_LINE_ATTRIBUTE = "data-heard";

/**
 * Lets the list of lines run along with the playback: while it plays, the row of the line heard (the last one at or
 * before the point) carries `data-heard`, and the list rolls so it stays in view, unless the keyboard focus is in the
 * list or `isFollowing` is off (the person rolled the list themselves). The mark is set on the two rows concerned
 * straight in the document, from the player's reports: no line is drawn anew for it.
 *
 * @param listRef The scrolling element that holds the rows.
 * @param transcriptLines The lines of the open recording, sorted by their time mark.
 * @returns Whether the list follows, and the function that switches it.
 */
export function useHeardTranscriptLineFollowing(
  listRef: RefObject<HTMLElement | null>,
  player: RecordingPlayer,
  transcriptLines: readonly TranscriptLineView[],
): [isFollowing: boolean, setIsFollowing: (isFollowing: boolean) => void] {
  const [isFollowing, setIsFollowing] = useState(true);
  // Syncs the mark on the heard line's row and the scroll position of the list (both outside React's drawing) with
  // the player's position. Runs again when the lines change, since a new row has no mark yet.
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    let heardTranscriptLineId: string | null = null;
    const showHeardTranscriptLine = () => {
      const { isPlaying, positionMediaMs } = player.getSnapshot();
      const heardTranscriptLine = isPlaying ? findTranscriptLineAtPosition(transcriptLines, positionMediaMs) : null;
      if ((heardTranscriptLine?.id ?? null) === heardTranscriptLineId) return;
      if (heardTranscriptLineId !== null)
        findTranscriptLineRow(list, heardTranscriptLineId)?.removeAttribute(HEARD_TRANSCRIPT_LINE_ATTRIBUTE);
      heardTranscriptLineId = heardTranscriptLine?.id ?? null;
      if (heardTranscriptLineId === null) return;
      const heardTranscriptLineRow = findTranscriptLineRow(list, heardTranscriptLineId);
      heardTranscriptLineRow?.setAttribute(HEARD_TRANSCRIPT_LINE_ATTRIBUTE, "");
      if (isFollowing && !list.contains(document.activeElement))
        heardTranscriptLineRow?.scrollIntoView({ block: "nearest" });
    };
    showHeardTranscriptLine();
    const unsubscribe = player.subscribe(showHeardTranscriptLine);
    return () => {
      unsubscribe();
      if (heardTranscriptLineId !== null)
        findTranscriptLineRow(list, heardTranscriptLineId)?.removeAttribute(HEARD_TRANSCRIPT_LINE_ATTRIBUTE);
    };
  }, [listRef, player, transcriptLines, isFollowing]);
  return [isFollowing, setIsFollowing];
}
