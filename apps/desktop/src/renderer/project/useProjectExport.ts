/**
 * “Alle Einsätze ausgeben”: starting the export of the chosen sessions, and how the last one ended. The run belongs to
 * the main process (`platform/exportRun.ts` mirrors it); the callbacks sit on the mutation, so they also run when the
 * overview has been left meanwhile.
 */
import { useIsMutating, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ProjectExportRequest } from "../../shared/api.ts";
import { useErrorToast } from "../errors/index.ts";
import {
  getExportRunQuery,
  getProjectExportOutcomeQuery,
  EXPORT_RUN_MUTATION_KEY,
  setProjectExportOutcome,
  usePlatform,
} from "../platform/index.ts";

/** Whether an export runs, of a session or of all, or was just asked for: then no other can start. */
export function useIsExportRunning(): boolean {
  const { data: exportRun } = useQuery(getExportRunQuery(usePlatform()));
  const startingCount = useIsMutating({ mutationKey: EXPORT_RUN_MUTATION_KEY });
  return Boolean(exportRun) || startingCount > 0;
}

/**
 * Starts the export of the chosen sessions.
 *
 * @returns `startProjectExport(request)`. A failed start is shown as a message; how the run ends arrives in the
 *   cache (`useProjectExportOutcome`).
 */
export function useStartProjectExportFunction(): (request: ProjectExportRequest) => void {
  const platform = usePlatform();
  const queryClient = useQueryClient();
  const showErrorToast = useErrorToast();
  const askForOutcome = () =>
    queryClient.invalidateQueries({ queryKey: getProjectExportOutcomeQuery(platform).queryKey });
  const startMutation = useMutation({
    mutationKey: EXPORT_RUN_MUTATION_KEY,
    mutationFn: (request: ProjectExportRequest) => platform.exportProject(request),
    onMutate: () => setProjectExportOutcome(queryClient, null),
    onSuccess: (projectExportOutcome) => {
      // Null: the folder dialog was cancelled and nothing started; what the last export came to stands again.
      if (!projectExportOutcome) return askForOutcome();
      setProjectExportOutcome(queryClient, projectExportOutcome);
    },
    onError: (error) => {
      showErrorToast(error);
      return askForOutcome();
    },
  });
  return (request) => startMutation.mutate(request);
}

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
  const { data: projectExportOutcome = null } = useQuery(getProjectExportOutcomeQuery(platform));
  return {
    projectExportOutcome,
    dismissOutcome: () => {
      setProjectExportOutcome(queryClient, null);
      platform.dismissProjectExportOutcome().catch(showErrorToast);
    },
  };
}
