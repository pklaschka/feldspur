import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useErrorToast } from "../../errors/index.ts";
import { getProjectExportOutcomeQuery, setProjectExportOutcome, usePlatform } from "../../platform/index.ts";

/**
 * How the last export of all sessions ended.
 *
 * @returns `projectExportOutcome`: `null` when there is nothing left to say; `dismissOutcome()`: the dialog about it was
 *   closed.
 */
export function useProjectExportOutcome() {
  const platform = usePlatform();
  const queryClient = useQueryClient();
  const showErrorToast = useErrorToast();
  const projectExportOutcome = useQuery(getProjectExportOutcomeQuery(platform)).data ?? null;
  return {
    projectExportOutcome,
    dismissOutcome: () => {
      setProjectExportOutcome(queryClient, null);
      platform.dismissProjectExportOutcome().catch(showErrorToast);
    },
  };
}
