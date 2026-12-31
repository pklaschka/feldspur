import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getExportFolderCheckOutcomeQuery, setExportFolderCheckOutcome } from "../../../platform/index.ts";
import { FolderCheckDialog } from "./FolderCheckDialog.tsx";

/**
 * Shows how the last check of an export folder ended, wherever the person is: it opens as soon as there is an outcome
 * to show (`useStartExportFolderCheckFunction` decides when) and drops it on closing. Mount it exactly once, at the
 * root.
 */
export function ExportFolderCheckOutcomeDialog() {
  const queryClient = useQueryClient();
  const { data: exportFolderCheckOutcome } = useQuery(getExportFolderCheckOutcomeQuery());
  return (
    <FolderCheckDialog
      exportFolderCheckOutcome={exportFolderCheckOutcome}
      onClose={() => setExportFolderCheckOutcome(queryClient, null)}
    />
  );
}
