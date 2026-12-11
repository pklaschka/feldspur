import { useEffect, useRef } from "react";
import { fileRowId } from "./FileRow.tsx";

/**
 * Rolls a file that has just appeared in the list into view: after collecting more files into a session that already
 * shows some, or when a step that took a file away is undone. Nothing moves when the room opens or another session is
 * shown, and nothing when the new file is folded away or filtered out.
 *
 * @param sessionId The session the list belongs to.
 * @param shown Ids of the files as the list shows them, top to bottom.
 * @param all Ids of all files of the session, shown or not.
 */
export function useNewInView(sessionId: string, shown: readonly string[], all: readonly string[]): void {
  const before = useRef<{ sessionId: string; ids: ReadonlySet<string> } | null>(null);
  useEffect(() => {
    const known = before.current;
    before.current = { sessionId, ids: new Set(all) };
    if (known?.sessionId !== sessionId) return;
    const fresh = shown.find((id) => !known.ids.has(id));
    if (fresh) document.getElementById(fileRowId(fresh))?.scrollIntoView({ block: "nearest" });
  }, [sessionId, shown, all]);
}
