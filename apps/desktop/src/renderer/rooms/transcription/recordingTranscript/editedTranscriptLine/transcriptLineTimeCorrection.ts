/**
 * Correcting the time marks of many lines one after the other: after “Zeit hierher” on a closed line the focus goes on
 * to the next one, so while the recording plays one key press per line is enough. A corrected line may move behind
 * lines whose turn is still to come, so the lines already corrected are remembered and passed over.
 */
import {
  TRANSCRIPT_LINE_ROW_ATTRIBUTE,
  SET_TRANSCRIPT_LINE_TIME_TO_POSITION_ATTRIBUTE,
} from "../../textFields/focusTargets.ts";

/** The lines corrected one after the other so far, and the line whose turn is next (`null`: none was left). */
let correctionRun: { correctedTranscriptLineIds: ReadonlySet<string>; nextTranscriptLineId: string | null } = {
  correctedTranscriptLineIds: new Set(),
  nextTranscriptLineId: null,
};

/**
 * Puts the focus on “Zeit hierher” of the line that is to be corrected next; after the last one it stays where it is.
 * Correcting another line than that one begins a new run.
 *
 * @param transcriptLineId The line whose time mark was just set, still at its old place in the list.
 */
export function goOnToNextTranscriptLineTime(transcriptLineId: string): void {
  const isRunGoingOn = correctionRun.nextTranscriptLineId === transcriptLineId;
  const correctedTranscriptLineIds = new Set(isRunGoingOn ? correctionRun.correctedTranscriptLineIds : []);
  correctedTranscriptLineIds.add(transcriptLineId);
  const row = document.querySelector(`[${TRANSCRIPT_LINE_ROW_ATTRIBUTE}="${CSS.escape(transcriptLineId)}"]`);
  const next = row && findNextSetTranscriptLineTimeToPositionButton(row, correctedTranscriptLineIds);
  correctionRun = { correctedTranscriptLineIds, nextTranscriptLineId: next?.transcriptLineId ?? null };
  next?.button.focus();
}

/** The button “Zeit hierher” of the first closed line below `row` that this run has not corrected yet. */
function findNextSetTranscriptLineTimeToPositionButton(row: Element, correctedTranscriptLineIds: ReadonlySet<string>) {
  for (let nextRow = row.nextElementSibling; nextRow; nextRow = nextRow.nextElementSibling) {
    const transcriptLineId = nextRow.getAttribute(TRANSCRIPT_LINE_ROW_ATTRIBUTE);
    if (transcriptLineId === null || correctedTranscriptLineIds.has(transcriptLineId)) continue;
    const button = nextRow.querySelector<HTMLElement>(`[${SET_TRANSCRIPT_LINE_TIME_TO_POSITION_ATTRIBUTE}]`);
    if (button) return { transcriptLineId, button };
  }
  return null;
}
