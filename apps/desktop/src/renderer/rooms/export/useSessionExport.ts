/**
 * The export of a session as the room “Ausgabe” starts, follows and ends it. The run belongs to the main process
 * (`platform/export/exportRun.ts` mirrors it); starting one is a mutation here, with its callbacks on the mutation, so they
 * also run when the room has been left meanwhile.
 */
import { useIsMutating, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { SessionExportRequest } from "../../../shared/api/index.ts";
import { useErrorToast } from "../../errors/index.ts";
import {
  getExportRunQuery,
  getSessionExportOutcomeQuery,
  getSessionExportOverviewQuery,
  EXPORT_RUN_MUTATION_KEY,
  setSessionExportOutcome,
  usePlatform,
} from "../../platform/index.ts";

/**
 * The running export, how the session's last one ended, and the calls of the room.
 *
 * @returns `exportRun`: the export that runs, of whichever session (`null`: none); `sessionExportOutcome`: how this
 *   session's last export ended; `isStarting`: an export was asked for, of a session or of all, and the main process
 *   has not said yet that it runs (or has said that it is over, but not yet how it ended); `startExport` (does nothing
 *   while one runs), `cancelExport`, `dismissOutcome`.
 */
export function useSessionExport(sessionId: string) {
  const platform = usePlatform();
  const queryClient = useQueryClient();
  const showErrorToast = useErrorToast();
  const exportRun = useQuery(getExportRunQuery(platform)).data ?? null;
  const sessionExportOutcome = useQuery(getSessionExportOutcomeQuery(platform, sessionId)).data ?? null;
  // The main process answers a started export only at its end, so the question stays open for the whole run.
  const isStarting = useIsMutating({ mutationKey: EXPORT_RUN_MUTATION_KEY }) > 0 && exportRun === null;
  const exportMutation = useMutation({
    mutationKey: EXPORT_RUN_MUTATION_KEY,
    mutationFn: (job: { sessionId: string; request: SessionExportRequest }) =>
      platform.exportSession(job.sessionId, job.request),
    onMutate: (job) => setSessionExportOutcome(queryClient, job.sessionId, null),
    onSuccess: (outcome, job) => {
      if (outcome) {
        setSessionExportOutcome(queryClient, job.sessionId, outcome);
        // The overview says whether the outcome still concerns the chosen folder (`outcomeMatch`). `followExportRun`
        // fetches it again only where it is shown; here it is also fetched for a room left meanwhile, so that its card
        // is there on coming back.
        return queryClient.invalidateQueries({
          queryKey: getSessionExportOverviewQuery(platform, job.sessionId).queryKey,
          refetchType: "inactive",
        });
      }
      // The folder dialog was cancelled and nothing started: what the main process still knows about the last
      // export is shown again.
      return queryClient.invalidateQueries({
        queryKey: getSessionExportOutcomeQuery(platform, job.sessionId).queryKey,
      });
    },
    onError: (error, job) => {
      showErrorToast(error);
      void queryClient.invalidateQueries({ queryKey: getSessionExportOutcomeQuery(platform, job.sessionId).queryKey });
    },
  });
  return {
    exportRun,
    sessionExportOutcome,
    isStarting,
    startExport: (request: SessionExportRequest = {}) => {
      // Asked from the mutation cache too: two clicks in a row come before the main process has said that one runs.
      const isBusy = exportRun !== null || queryClient.isMutating({ mutationKey: EXPORT_RUN_MUTATION_KEY }) > 0;
      if (!isBusy) exportMutation.mutate({ sessionId, request });
    },
    cancelExport: () => {
      if (exportRun && !exportRun.isCancelling) platform.cancelExportRun().catch(showErrorToast);
    },
    dismissOutcome: () => {
      setSessionExportOutcome(queryClient, sessionId, null);
      // A folder chosen for one time counts again now, which the overview says.
      platform
        .dismissSessionExportOutcome(sessionId)
        .then(() =>
          queryClient.invalidateQueries({ queryKey: getSessionExportOverviewQuery(platform, sessionId).queryKey }),
        )
        .catch(showErrorToast);
    },
  };
}
