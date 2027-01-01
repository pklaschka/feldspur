import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ProjectExportRequest } from "../../../shared/api/index.ts";
import { useErrorToast } from "../../errors/index.ts";
import {
  EXPORT_RUN_MUTATION_KEY,
  getProjectExportOutcomeQuery,
  setProjectExportOutcome,
  usePlatform,
} from "../../platform/index.ts";

/**
 * “Alle Einsätze ausgeben”: starts the export of the chosen sessions. The run belongs to the main process
 * (`platform/export/exportRun.ts` mirrors it); the callbacks sit on the mutation, so they also run when the overview has been
 * left meanwhile.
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
      // Null: the folder dialog was cancelled and nothing started; the outcome of the last export is shown again.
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
