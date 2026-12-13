import { useNavigate, useSearch } from "@tanstack/react-router";
import type { SessionView, SourceRow } from "../../../shared/api.ts";

/**
 * The file the sidebar is about: the one the address names as selected (`?source=`), if the session holds it. A
 * selected diary entry opens no sidebar.
 *
 * @returns The file, or `null`; and `closeInspector`, which unselects it.
 */
export function useInspectedFile(view: SessionView): { inspectedFile: SourceRow | null; closeInspector: () => void } {
  const navigate = useNavigate();
  const search: { source?: string } = useSearch({ strict: false });
  const inspectedFile = view.rows.find((row) => row.id === search.source) ?? null;
  const closeInspector = () =>
    void navigate({ to: ".", search: (previous) => ({ ...previous, source: undefined }), replace: true });
  return { inspectedFile, closeInspector };
}
