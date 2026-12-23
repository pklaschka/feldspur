/**
 * The export of a session as the room “Ausgabe” starts, follows and ends it. The run belongs to the main process
 * (`platform/outputRun.ts` mirrors it); starting one is a mutation here, with its callbacks on the mutation, so they
 * also run when the room has been left meanwhile.
 */
import { useIsMutating, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { SessionExportRequest } from "../../../shared/api.ts";
import { useErrorToast } from "../../errors/index.ts";
import {
  getOutputRunQuery,
  getSessionOutputOutcomeQuery,
  OUTPUT_RUN_MUTATION_KEY,
  setSessionOutputOutcome,
  usePlatform,
} from "../../platform/index.ts";

/**
 * The running export, how the session's last one ended, and the calls of the room.
 *
 * @returns `outputRun`: the export that runs, of whichever session (`null`: none); `sessionOutputOutcome`: how this
 *   session's last export ended; `isStarting`: an export was asked for and the main process has not said yet that it
 *   runs; `startExport` (does nothing while one runs), `cancelExport`, `dismissOutcome`.
 */
export function useSessionExport(sessionId: string) {
  const platform = usePlatform();
  const queryClient = useQueryClient();
  const showErrorToast = useErrorToast();
  const { data: outputRun = null } = useQuery(getOutputRunQuery(platform));
  const outcomeQuery = getSessionOutputOutcomeQuery(platform, sessionId);
  const { data: sessionOutputOutcome = null } = useQuery(outcomeQuery);
  const isStarting = useIsMutating({ mutationKey: OUTPUT_RUN_MUTATION_KEY }) > 0;
  const exportMutation = useMutation({
    mutationKey: OUTPUT_RUN_MUTATION_KEY,
    mutationFn: (job: { sessionId: string; request: SessionExportRequest }) =>
      platform.exportSession(job.sessionId, job.request),
    onMutate: (job) => setSessionOutputOutcome(queryClient, job.sessionId, null),
    onSuccess: (outcome, job) => {
      if (outcome) return setSessionOutputOutcome(queryClient, job.sessionId, outcome);
      // The folder dialog was cancelled and nothing started: what the main process still knows about the last
      // export stands again.
      return queryClient.invalidateQueries({
        queryKey: getSessionOutputOutcomeQuery(platform, job.sessionId).queryKey,
      });
    },
    onError: (error, job) => {
      showErrorToast(error);
      void queryClient.invalidateQueries({ queryKey: getSessionOutputOutcomeQuery(platform, job.sessionId).queryKey });
    },
  });
  return {
    outputRun,
    sessionOutputOutcome,
    isStarting,
    startExport: (request: SessionExportRequest = {}) => {
      // Asked from the mutation cache too: two clicks in a row come before the main process has said that one runs.
      const isBusy = outputRun !== null || queryClient.isMutating({ mutationKey: OUTPUT_RUN_MUTATION_KEY }) > 0;
      if (!isBusy) exportMutation.mutate({ sessionId, request });
    },
    cancelExport: () => {
      if (outputRun && !outputRun.isCancelling) platform.cancelOutputRun().catch(showErrorToast);
    },
    dismissOutcome: () => {
      setSessionOutputOutcome(queryClient, sessionId, null);
      platform.dismissSessionOutputOutcome(sessionId).catch(showErrorToast);
    },
  };
}
