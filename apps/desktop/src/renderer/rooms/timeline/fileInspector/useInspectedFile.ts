import { useNavigate, useSearch } from "@tanstack/react-router";
import type { SessionView, SourceView } from "../../../../shared/api.ts";
import { ITEM_ID_ATTRIBUTE } from "../tracks/TimelineItemButton.tsx";
import { getItemSelector } from "../tracks/useItemFocus.ts";

/** The item on the axis that Tab reaches, for a file that has no item of its own (no time yet). */
const TAB_STOP_ITEM_SELECTOR = `[${ITEM_ID_ATTRIBUTE}][tabindex="0"]`;

/** Any item on the axis. */
const ITEM_SELECTOR = `[${ITEM_ID_ATTRIBUTE}]`;

/**
 * The file the sidebar is about: the one the address names as selected (`?source=`), if the session holds it. A
 * selected diary entry (`?diaryEntry=`) opens no sidebar.
 *
 * @returns The file, or `null`; `closeInspector`, which unselects it, keeps the address's other search
 *   parameters, and puts the focus back on the file's item on the axis (or, for a file without a time, on the item
 *   Tab reaches there), so it does not fall to the start of the page with the closing button; and
 *   `closeInspectorOfRemovedFile`, the same for a file that was just taken out of the session, whose item goes as
 *   well: the focus moves to another item.
 */
export function useInspectedFile(sessionView: SessionView) {
  const navigate = useNavigate();
  const search: { source?: string } = useSearch({ strict: false });
  const inspectedFile: SourceView | null = sessionView.sources.find((source) => source.id === search.source) ?? null;
  const unselectFile = () =>
    void navigate({ to: ".", search: (previous) => ({ ...previous, source: undefined }), replace: true });
  const closeInspector = () => {
    const itemOnAxis =
      (inspectedFile && document.querySelector<HTMLElement>(getItemSelector(inspectedFile.id))) ??
      document.querySelector<HTMLElement>(TAB_STOP_ITEM_SELECTOR);
    itemOnAxis?.focus();
    unselectFile();
  };
  const closeInspectorOfRemovedFile = (removedFileId: string) => {
    findFocusTargetWithoutFile(removedFileId)?.focus();
    unselectFile();
  };
  return { inspectedFile, closeInspector, closeInspectorOfRemovedFile };
}

/**
 * The item on the axis that takes the focus when the sidebar of a file that is gone closes: the one Tab reaches, or
 * else the first, but never the gone file's own item, which is about to vanish. Without any other item, the main
 * area of the page (`<main>`, which can hold the focus), so the focus does not fall to the start of the page.
 */
function findFocusTargetWithoutFile(fileId: string): HTMLElement | null {
  const fileItemSelector = getItemSelector(fileId);
  return (
    document.querySelector<HTMLElement>(`${TAB_STOP_ITEM_SELECTOR}:not(${fileItemSelector})`) ??
    document.querySelector<HTMLElement>(`${ITEM_SELECTOR}:not(${fileItemSelector})`) ??
    document.querySelector<HTMLElement>("main")
  );
}
