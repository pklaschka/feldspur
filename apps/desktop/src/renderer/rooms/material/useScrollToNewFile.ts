import { useEffect, useRef } from "react";
import { getFileRowId } from "./FileRow.tsx";

/**
 * Rolls a file that has just appeared in the list into view: after collecting more files into a session that already
 * shows some, or when a step that took a file away is undone. Nothing moves when the room opens or another session is
 * shown, and nothing when the new file is folded away or filtered out.
 *
 * @param sessionId The session the list belongs to.
 * @param shownIds Ids of the files as the list shows them, top to bottom.
 * @param allSources All files of the session, shown or not.
 */
export function useScrollToNewFile(
  sessionId: string,
  shownIds: readonly string[],
  allSources: readonly { id: string }[],
): void {
  const previousList = useRef<{ sessionId: string; ids: ReadonlySet<string> } | null>(null);
  useEffect(() => {
    const previous = previousList.current;
    previousList.current = { sessionId, ids: new Set(allSources.map((source) => source.id)) };
    if (previous?.sessionId !== sessionId) return;
    const newId = shownIds.find((sourceId) => !previous.ids.has(sourceId));
    if (newId) document.getElementById(getFileRowId(newId))?.scrollIntoView({ block: "nearest" });
  }, [sessionId, shownIds, allSources]);
}
