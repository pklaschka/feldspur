import { useEffect, useEffectEvent, useState, type RefObject } from "react";
import type { TranscriptLineView } from "../../../../shared/api.ts";
import type { RecordingPlayer } from "../recording/recordingPlayer.ts";
import { findTranscriptLineAtPosition } from "./transcriptLines.ts";
import { TRANSCRIPT_LINE_ROW_ATTRIBUTE } from "./TranscriptLineRow.tsx";

/** Marks the row of the line heard right now, set while the recording plays. */
const HEARD_TRANSCRIPT_LINE_ATTRIBUTE = "data-heard";

/** The row of a line in the list, by the line's id. */
function findTranscriptLineRow(list: HTMLElement | null, transcriptLineId: string): HTMLElement | null {
  return (
    list?.querySelector<HTMLElement>(`[${TRANSCRIPT_LINE_ROW_ATTRIBUTE}="${CSS.escape(transcriptLineId)}"]`) ?? null
  );
}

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

/**
 * Rolls the list of lines to where one looks: as it opens, to the line at the point of the playback, which then stands
 * at the lower edge right above the row for new lines; and to each line just typed, wherever its time mark puts it.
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
  // Syncs the scroll position of the list with the point of the playback while it stands: as the list opens, the line
  // there is put at the lower edge (one frame later, once an arrival has set the point); after that a jump (the
  // waveform, the minimap, a search hit) rolls the line there into view. While it plays,
  // `useHeardTranscriptLineFollowing` rolls.
  const showTranscriptLineAtPosition = useEffectEvent((block: ScrollLogicalPosition) => {
    const list = listRef.current;
    const { isPlaying, positionMediaMs } = player.getSnapshot();
    if (!list || isPlaying || list.contains(document.activeElement)) return;
    const transcriptLineAtPosition = findTranscriptLineAtPosition(transcriptLines, positionMediaMs);
    if (transcriptLineAtPosition) findTranscriptLineRow(list, transcriptLineAtPosition.id)?.scrollIntoView({ block });
  });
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
