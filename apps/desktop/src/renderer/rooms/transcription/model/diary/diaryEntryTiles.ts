/**
 * The strip of tiles above the diary transcription sheet: which entries it shows and how much of each is typed up. Pure
 * calculation, tested in `apps/desktop/test/renderer/rooms/transcription/diary/room-transcription-diary-entry-tiles.test.ts`.
 */
import type { DiaryEntryMode, DiaryEntryView, SessionView } from "../../../../../shared/api/index.ts";
import { shortenText } from "../../../../model/index.ts";
import { getDiaryEntriesOfScan, getDiaryTranscriptionOrder, isContextDiaryEntry } from "../diaryTranscriptionOrder.ts";

/**
 * How much of an entry is typed up: its entry mode once it is, `untranscribed` before, whatever entry mode is preset.
 */
export type DiaryEntryTileState = DiaryEntryMode | "untranscribed";

/** One tile of the strip. */
export interface DiaryEntryTile {
  diaryEntry: DiaryEntryView;
  /** What is written on the tile: the entry's number on its scan (“31”), or a context item's label (“K 2”). */
  tileLabel: string;
  tileState: DiaryEntryTileState;
}

/** How much of an entry's text the tooltip of its tile shows, in characters. */
const TOOLTIP_TEXT_LENGTH = 80;

/** The states in the order of the legend: most text first. */
export const DIARY_ENTRY_TILE_STATES = [
  "full",
  "short",
  "scan",
  "untranscribed",
] as const satisfies readonly DiaryEntryTileState[];

/**
 * The tiles for the open entry: all entries of its scan, in the order counted by “Eintrag 2 von 3”; for an entry
 * without a scan the entries without one; for a context item all context items that have an entry.
 *
 * @param openTileState The state of the open entry, given what is typed and chosen right now; the others are as saved.
 */
export function getDiaryEntryTiles(
  sessionView: Pick<SessionView, "sources" | "diaryEntries">,
  openDiaryEntry: DiaryEntryView,
  openTileState: DiaryEntryTileState,
): DiaryEntryTile[] {
  const isContext = isContextDiaryEntry(openDiaryEntry);
  const shownDiaryEntries = isContext
    ? getDiaryTranscriptionOrder(sessionView).filter(isContextDiaryEntry)
    : getDiaryEntriesOfScan(sessionView, openDiaryEntry);
  return shownDiaryEntries.map((diaryEntry, tileIndex) => ({
    diaryEntry,
    tileLabel: isContext ? diaryEntry.label : String(tileIndex + 1),
    tileState:
      diaryEntry.id === openDiaryEntry.id
        ? openTileState
        : diaryEntry.isTranscribed
          ? diaryEntry.diaryEntryMode
          : "untranscribed",
  }));
}

/** The beginning of the text an entry has in the session transcript; empty for “Nur Scan”. */
export function getTextBeginning({ diaryEntryMode, shortText, fullText }: DiaryEntryView): string {
  const text = diaryEntryMode === "scan" ? "" : diaryEntryMode === "short" ? shortText : fullText;
  return shortenText(text, TOOLTIP_TEXT_LENGTH);
}
