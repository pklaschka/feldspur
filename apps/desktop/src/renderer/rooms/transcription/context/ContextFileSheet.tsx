/**
 * The sheet of a file kept as context in the room “Transkription”. Placeholder of package F (Stufe 6): the props are
 * the contract, the content follows.
 */
import type { ReactNode } from "react";
import type { ContextView, SessionView } from "../../../../shared/api.ts";

/** Properties of `ContextFileSheet`: fixed for Stufe 6, the room hands exactly these. */
export interface ContextFileSheetProps {
  sessionView: SessionView;
  /** The open context item, which is a file (`sourceId` is set). */
  context: ContextView;
}

/**
 * The sheet of a file kept as context (a photo, a PDF, a scan) over the whole width right of the list: the picture on
 * the left, “Titel”, “Entstanden” and “Erwähnt in” on the right. The room gives it a `key` per item.
 */
export function ContextFileSheet(_props: ContextFileSheetProps): ReactNode {
  return null;
}
