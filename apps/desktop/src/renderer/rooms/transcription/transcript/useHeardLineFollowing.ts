import { useEffect, useEffectEvent, useState, type RefObject } from "react";
import type { TranscriptView } from "../../../../shared/api.ts";
import type { RecordingPlayer } from "../recording/recordingPlayer.ts";
import { findLineAtPosition } from "./lines.ts";
import { LINE_ROW_ATTRIBUTE } from "./TranscriptLineRow.tsx";

/** Marks the row of the line heard right now, set while the recording plays. */
const HEARD_LINE_ATTRIBUTE = "data-heard";

/** The row of a line in the list, by the line's id. */
function findLineRow(list: HTMLElement | null, lineId: string): HTMLElement | null {
  return list?.querySelector<HTMLElement>(`[${LINE_ROW_ATTRIBUTE}="${CSS.escape(lineId)}"]`) ?? null;
}

/**
 * Lets the list of lines run along with the playback: while it plays, the row of the line heard (the last one at or
 * before the point) carries `data-heard`, and the list rolls so it stays in view, unless the keyboard focus is in the
 * list or `isFollowing` is off (the person rolled the list themselves). The mark is set on the two rows concerned
 * straight in the document, from the player's reports: no line is drawn anew for it.
 *
 * @param listRef The scrolling element that holds the rows.
 * @param lines The lines of the open recording, sorted by their time mark.
 * @returns Whether the list follows, and the function that switches it.
 */
export function useHeardLineFollowing(
  listRef: RefObject<HTMLElement | null>,
  player: RecordingPlayer,
  lines: readonly TranscriptView[],
): [isFollowing: boolean, setIsFollowing: (isFollowing: boolean) => void] {
  const [isFollowing, setIsFollowing] = useState(true);
  // Syncs the mark on the heard line's row and the scroll position of the list (both outside React's drawing) with
  // the player's position. Runs again when the lines change, since a new row has no mark yet.
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    let heardLineId: string | null = null;
    const showHeardLine = () => {
      const { isPlaying, positionMediaMs } = player.getSnapshot();
      const heardLine = isPlaying ? findLineAtPosition(lines, positionMediaMs) : null;
      if ((heardLine?.id ?? null) === heardLineId) return;
      if (heardLineId !== null) findLineRow(list, heardLineId)?.removeAttribute(HEARD_LINE_ATTRIBUTE);
      heardLineId = heardLine?.id ?? null;
      if (heardLineId === null) return;
      const heardLineRow = findLineRow(list, heardLineId);
      heardLineRow?.setAttribute(HEARD_LINE_ATTRIBUTE, "");
      if (isFollowing && !list.contains(document.activeElement)) heardLineRow?.scrollIntoView({ block: "nearest" });
    };
    showHeardLine();
    const unsubscribe = player.subscribe(showHeardLine);
    return () => {
      unsubscribe();
      if (heardLineId !== null) findLineRow(list, heardLineId)?.removeAttribute(HEARD_LINE_ATTRIBUTE);
    };
  }, [listRef, player, lines, isFollowing]);
  return [isFollowing, setIsFollowing];
}

/**
 * Rolls the list of lines to where one looks: as it opens, to the line at the point of the playback, which then stands
 * at the lower edge right above the row for new lines; and to each line just typed, wherever its time mark puts it.
 *
 * @param lastCreatedLineId Id of the line typed last while it is on its way into the project; `null` for none.
 */
export function useListScrollToLines(
  listRef: RefObject<HTMLElement | null>,
  player: RecordingPlayer,
  lines: readonly TranscriptView[],
  lastCreatedLineId: string | null,
): void {
  // Syncs the scroll position of the list with the point of the playback while it stands: as the list opens, the line
  // there is put at the lower edge (one frame later, once an arrival has set the point); after that a jump (the
  // waveform, the day strip, a search hit) rolls the line there into view. While it plays, `useHeardLineFollowing`
  // rolls.
  const showLineAtPosition = useEffectEvent((block: ScrollLogicalPosition) => {
    const list = listRef.current;
    const { isPlaying, positionMediaMs } = player.getSnapshot();
    if (!list || isPlaying || list.contains(document.activeElement)) return;
    const lineAtPosition = findLineAtPosition(lines, positionMediaMs);
    if (lineAtPosition) findLineRow(list, lineAtPosition.id)?.scrollIntoView({ block });
  });
  useEffect(() => {
    let shownPositionMediaMs = player.getSnapshot().positionMediaMs;
    const openingFrame = requestAnimationFrame(() => showLineAtPosition("end"));
    const unsubscribe = player.subscribe(() => {
      const { positionMediaMs } = player.getSnapshot();
      if (positionMediaMs === shownPositionMediaMs) return;
      shownPositionMediaMs = positionMediaMs;
      showLineAtPosition("nearest");
    });
    return () => {
      cancelAnimationFrame(openingFrame);
      unsubscribe();
    };
  }, [listRef, player]);
  // Syncs the scroll position of the list with the line typed last: one's own new line always rolls into view.
  useEffect(() => {
    if (lastCreatedLineId !== null)
      findLineRow(listRef.current, lastCreatedLineId)?.scrollIntoView({ block: "nearest" });
  }, [listRef, lastCreatedLineId]);
}
