/**
 * The sheet for typing up a diary entry in the room “Transkription”. Placeholder of package F (Stufe 6): the props are
 * the contract, the content follows.
 */
import type { ReactNode } from "react";
import type { DiaryEntryView, SessionView } from "../../../../shared/api.ts";

/** Properties of `DiaryTypingUpSheet`: fixed for Stufe 6, the room hands exactly these. */
export interface DiaryTypingUpSheetProps {
  sessionView: SessionView;
  /** The open diary entry, or the entry of a context item (with a frame, or a text without a scan). */
  diaryEntry: DiaryEntryView;
}

/**
 * The typing-up sheet over the whole width right of the list: the scan of the entry on the left, its text on the right
 * (“Nur Scan”, “Kurzform”, “Volltext”), “Voriger” and “Nächster Eintrag”, and what comes after. The room gives it a
 * `key` per entry, so it starts fresh with each.
 */
export function DiaryTypingUpSheet(_props: DiaryTypingUpSheetProps): ReactNode {
  return null;
}
