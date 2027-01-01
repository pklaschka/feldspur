import { useEffect, useState, type RefObject } from "react";
import type { TranscriptLineView } from "../../../../shared/api/index.ts";
import type { RecordingPlayer } from "../recordingPlayer/index.ts";
import { findTranscriptLineRow } from "./findTranscriptLineRow.ts";
import { findTranscriptLineAtPosition } from "../model/index.ts";

/** Marks the row of the active line. */
const ACTIVE_TRANSCRIPT_LINE_ATTRIBUTE = "data-active";

/**
 * Marks the active line and lets the list of lines run along with the playback. The active line is the last one at or
 * before the point of the playback, whether it plays or is paused; its row carries `data-active`. While it plays, the
 * list scrolls so that row stays in view, unless the keyboard focus is in the list or `isFollowing` is off (the person
 * scrolled the list themselves); while it is paused, `useListScrollToTranscriptLines` scrolls after a jump. The mark is
 * set on the two rows concerned directly in the document, from the player's reports: no line re-renders for it.
 *
 * @param listRef The scrolling element that holds the rows.
 * @param transcriptLines The lines of the open recording, sorted by their time mark.
 * @returns Whether the list follows, and the function that switches it.
 */
export function useActiveTranscriptLineFollowing(
  listRef: RefObject<HTMLElement | null>,
  player: RecordingPlayer,
  transcriptLines: readonly TranscriptLineView[],
): [isFollowing: boolean, setIsFollowing: (isFollowing: boolean) => void] {
  const [isFollowing, setIsFollowing] = useState(true);
  // Syncs the mark on the active line's row and the scroll position of the list (both outside React's drawing) with
  // the player's position. Runs again when the lines change, since a new row has no mark yet.
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    let activeTranscriptLineId: string | null = null;
    const showActiveTranscriptLine = () => {
      const { isPlaying, activeMediaMs } = player.getSnapshot();
      const activeTranscriptLine = findTranscriptLineAtPosition(transcriptLines, activeMediaMs);
      if ((activeTranscriptLine?.id ?? null) === activeTranscriptLineId) return;
      if (activeTranscriptLineId !== null)
        findTranscriptLineRow(list, activeTranscriptLineId)?.removeAttribute(ACTIVE_TRANSCRIPT_LINE_ATTRIBUTE);
      activeTranscriptLineId = activeTranscriptLine?.id ?? null;
      if (activeTranscriptLineId === null) return;
      const activeTranscriptLineRow = findTranscriptLineRow(list, activeTranscriptLineId);
      activeTranscriptLineRow?.setAttribute(ACTIVE_TRANSCRIPT_LINE_ATTRIBUTE, "");
      if (isPlaying && isFollowing && !list.contains(document.activeElement))
        activeTranscriptLineRow?.scrollIntoView({ block: "nearest" });
    };
    showActiveTranscriptLine();
    const unsubscribe = player.subscribe(showActiveTranscriptLine);
    return () => {
      unsubscribe();
      if (activeTranscriptLineId !== null)
        findTranscriptLineRow(list, activeTranscriptLineId)?.removeAttribute(ACTIVE_TRANSCRIPT_LINE_ATTRIBUTE);
    };
  }, [listRef, player, transcriptLines, isFollowing]);
  return [isFollowing, setIsFollowing];
}
