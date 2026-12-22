import { useEffect, useRef } from "react";
import { getFileRowId } from "./FileRow.tsx";

/**
 * Rolls a file that has just appeared in the list into view: after collecting more files into a session that already
 * shows some, or when a step that took a file away is undone. Nothing moves when the room opens or another session is
 * shown, and nothing when the new file is folded away or filtered out.
 *
 * @param sessionId The session the list belongs to.
 * @param shownSourceIds Ids of the files as the list shows them, top to bottom.
 * @param allSources All files of the session, shown or not.
 */
export function useScrollToNewFile(
  sessionId: string,
  shownSourceIds: readonly string[],
  allSources: readonly { id: string }[],
): void {
  const previousListRef = useRef<{ sessionId: string; ids: ReadonlySet<string> } | null>(null);
  // Syncs the scroll position with the files of the session: the first one that was not there before rolls into view.
  useEffect(() => {
    const previous = previousListRef.current;
    previousListRef.current = { sessionId, ids: new Set(allSources.map((source) => source.id)) };
    if (previous?.sessionId !== sessionId) return;
    const newSourceId = shownSourceIds.find((sourceId) => !previous.ids.has(sourceId));
    if (newSourceId) document.getElementById(getFileRowId(newSourceId))?.scrollIntoView({ block: "nearest" });
  }, [sessionId, shownSourceIds, allSources]);
}
