/**
 * “Alle Einsätze ausgeben”: starting the export of the chosen sessions, and how the last one ended. The run belongs to
 * the main process (`platform/outputRun.ts` mirrors it); the callbacks sit on the mutation, so they also run when the
 * overview has been left meanwhile.
 */
import { useIsMutating, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useErrorToast } from "../errors/index.ts";
import {
  getOutputRunQuery,
  getProjectOutputOutcomeQuery,
  OUTPUT_RUN_MUTATION_KEY,
  setProjectOutputOutcome,
  usePlatform,
} from "../platform/index.ts";

/** Whether an export runs, of a session or of all, or was just asked for: then no other can start. */
export function useIsOutputRunning(): boolean {
  const { data: outputRun } = useQuery(getOutputRunQuery(usePlatform()));
  const startingCount = useIsMutating({ mutationKey: OUTPUT_RUN_MUTATION_KEY });
  return Boolean(outputRun) || startingCount > 0;
}

/**
 * Starts the export of the chosen sessions.
 *
 * @returns `startProjectOutput(sessionIds)`. A failed start is shown as a message; how the run ends arrives in the
 *   cache (`useProjectOutputOutcome`).
 */
export function useStartProjectOutput(): (sessionIds: string[]) => void {
  const platform = usePlatform();
  const queryClient = useQueryClient();
  const showErrorToast = useErrorToast();
  const askForOutcome = () =>
    queryClient.invalidateQueries({ queryKey: getProjectOutputOutcomeQuery(platform).queryKey });
  const startMutation = useMutation({
    mutationKey: OUTPUT_RUN_MUTATION_KEY,
    mutationFn: (sessionIds: string[]) => platform.exportProject({ sessionIds }),
    onMutate: () => setProjectOutputOutcome(queryClient, null),
    onSuccess: (projectExportResult) => {
      // Null: the folder dialog was cancelled and nothing started; what the last export came to stands again.
      if (!projectExportResult) return askForOutcome();
      setProjectOutputOutcome(queryClient, projectExportResult);
    },
    onError: (error) => {
      showErrorToast(error);
      return askForOutcome();
    },
  });
  return (sessionIds) => startMutation.mutate(sessionIds);
}

/**
 * How the last export of all sessions ended.
 *
 * @returns `projectExportResult`: `null` when there is nothing left to say; `dismiss()`: the dialog about it was
 *   closed.
 */
export function useProjectOutputOutcome() {
  const platform = usePlatform();
  const queryClient = useQueryClient();
  const showErrorToast = useErrorToast();
  const { data: projectExportResult = null } = useQuery(getProjectOutputOutcomeQuery(platform));
  return {
    projectExportResult,
    dismiss: () => {
      setProjectOutputOutcome(queryClient, null);
      platform.dismissProjectOutputOutcome().catch(showErrorToast);
    },
  };
}
