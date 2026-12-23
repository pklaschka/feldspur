import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getOutputFolderCheckOutcomeQuery, setOutputFolderCheckOutcome } from "../../platform/index.ts";
import { FolderCheckDialog } from "./FolderCheckDialog.tsx";

/**
 * Shows how the last check of an output folder ended, wherever the person is: it opens as soon as there is an outcome
 * to show (`useStartOutputFolderCheckFunction` decides when) and drops it on closing. Mount it exactly once, at the
 * root.
 */
export function OutputFolderCheckOutcomeDialog() {
  const queryClient = useQueryClient();
  const { data: outputFolderCheckOutcome } = useQuery(getOutputFolderCheckOutcomeQuery());
  return (
    <FolderCheckDialog
      outputFolderCheckOutcome={outputFolderCheckOutcome}
      onClose={() => setOutputFolderCheckOutcome(queryClient, null)}
    />
  );
}
