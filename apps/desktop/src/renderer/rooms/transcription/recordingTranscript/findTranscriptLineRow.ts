import { TRANSCRIPT_LINE_ROW_ATTRIBUTE } from "../textFields/focusTargets.ts";

/** The row of a line in the list, by the line's id. */
export function findTranscriptLineRow(list: HTMLElement | null, transcriptLineId: string): HTMLElement | null {
  return (
    list?.querySelector<HTMLElement>(`[${TRANSCRIPT_LINE_ROW_ATTRIBUTE}="${CSS.escape(transcriptLineId)}"]`) ?? null
  );
}
