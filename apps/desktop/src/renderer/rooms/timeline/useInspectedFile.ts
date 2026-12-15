import { useNavigate, useSearch } from "@tanstack/react-router";
import type { SessionView, SourceRow } from "../../../shared/api.ts";
import { ITEM_ID_ATTRIBUTE } from "./TimelineItemButton.tsx";
import { getItemSelector } from "./useItemFocus.ts";

/** The item on the axis that Tab reaches, for a file that has no item of its own (no time yet). */
const TAB_STOP_ITEM_SELECTOR = `[${ITEM_ID_ATTRIBUTE}][tabindex="0"]`;

/**
 * The file the sidebar is about: the one the address names as selected (`?source=`), if the session holds it. A
 * selected diary entry (`?entry=`) opens no sidebar.
 *
 * @returns The file, or `null`; and `closeInspector`, which unselects it, keeps the address's other search
 *   parameters, and puts the focus back on the file's item on the axis (or, for a file without a time, on the item
 *   Tab reaches there), so it does not fall to the start of the page with the closing button.
 */
export function useInspectedFile(view: SessionView): { inspectedFile: SourceRow | null; closeInspector: () => void } {
  const navigate = useNavigate();
  const search: { source?: string } = useSearch({ strict: false });
  const inspectedFile = view.rows.find((source) => source.id === search.source) ?? null;
  const closeInspector = () => {
    const itemOnAxis =
      (inspectedFile && document.querySelector<HTMLElement>(getItemSelector(inspectedFile.id))) ??
      document.querySelector<HTMLElement>(TAB_STOP_ITEM_SELECTOR);
    itemOnAxis?.focus();
    void navigate({ to: ".", search: (previous) => ({ ...previous, source: undefined }), replace: true });
  };
  return { inspectedFile, closeInspector };
}
