/**
 * The audio analysis from the room's side (“Vorschläge aus den Tonspuren suchen”): starting it, following how far it
 * has come, cancelling it, and what it says at the end. The room asks the main process like for any other change (a
 * mutation here) and puts the answer into the cache.
 */
import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useIsMutating, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { restoreFromWire } from "@feldspur/core/errors";
import {
  getAnalysisErrorQuery,
  getAnalysisRunQuery,
  invalidateEnvelopes,
  setAnalysisError,
  setSessionView,
  usePlatform,
} from "../../platform/index.ts";
import { useErrorToast } from "../../errors/index.ts";
import { showToast } from "../../ui/index.ts";

/** Names the mutation in the cache, so that a second start can see the first before any report has come back. */
const ANALYSIS_MUTATION_KEY = ["rooms/timeline", "analysis"] as const;

/**
 * The audio analysis for the task panel: asks the main process to compare the session's audio tracks and puts its
 * answer into the cache (the new view with the suggestions, what went wrong). A run that went through says at the
 * upper edge how many suggestions wait now; so does a cancelled one. What runs meanwhile is the main process's to
 * say; it arrives in the cache through `platform`.
 *
 * @param sessionId The session whose audio tracks are compared.
 * @returns `currentRun`: the run, whichever session it belongs to (`null`: none); `isRunning`: a run is asked for or
 *   under way, also before the main process has said so; `error`: what went wrong last time
 *   (`null`: nothing); `start`: starts a run, a call while one runs does nothing; `cancel`: asks the main process to
 *   stop, what is analysed until then stays; `dismissError`: takes the note about the last run away.
 */
export function useAnalysis(sessionId: string) {
  const platform = usePlatform();
  const client = useQueryClient();
  const { t } = useLingui();
  const showErrorToast = useErrorToast();
  const { data: currentRun = null } = useQuery(getAnalysisRunQuery(platform));
  const { data: error } = useQuery(getAnalysisErrorQuery(sessionId));
  const startingRunCount = useIsMutating({ mutationKey: ANALYSIS_MUTATION_KEY });
  const analysisMutation = useMutation({
    mutationKey: ANALYSIS_MUTATION_KEY,
    mutationFn: (analyzedSessionId: string) => platform.analyze(analyzedSessionId),
    // On the mutation, not on the call: they also run when the room that started it has been left meanwhile.
    onMutate: (analyzedSessionId) => setAnalysisError(client, analyzedSessionId, null),
    onSuccess: (result, analyzedSessionId) => {
      setSessionView(client, analyzedSessionId, result.sessionView);
      if (result.cancelled) {
        showToast({
          tone: "info",
          text: t({
            comment: "Toast after “Abbrechen” while the audio tracks were compared",
            message: "Suche abgebrochen. Was schon verglichen ist, bleibt.",
          }),
        });
        return;
      }
      setAnalysisError(client, analyzedSessionId, result.failed ? restoreFromWire(result.failed) : null);
      const proposalCount = result.sessionView.proposals.length;
      showToast({
        text: t({
          comment: "Toast after the audio tracks were compared; {proposalCount}: suggestions that wait in the table",
          message: plural(proposalCount, {
            0: "Tonspuren verglichen: kein Vorschlag.",
            one: "Tonspuren verglichen: # Vorschlag.",
            other: "Tonspuren verglichen: # Vorschläge.",
          }),
        }),
      });
    },
    onError: (analysisError, analyzedSessionId) => setAnalysisError(client, analyzedSessionId, analysisError),
    // Also after a cancelled or failed run: what was analysed until then is stored, with its envelope.
    onSettled: (_result, _error, analyzedSessionId) => invalidateEnvelopes(client, analyzedSessionId),
  });
  return {
    currentRun,
    isRunning: currentRun !== null || startingRunCount > 0,
    error,
    start: () => {
      // Asked from the mutation cache too: two clicks in a row come before the main process has said that one runs.
      const isBusy = currentRun !== null || client.isMutating({ mutationKey: ANALYSIS_MUTATION_KEY }) > 0;
      if (!isBusy) analysisMutation.mutate(sessionId);
    },
    cancel: () => {
      if (currentRun && !currentRun.cancelling) platform.cancelAnalyze(currentRun.sessionId).catch(showErrorToast);
    },
    dismissError: () => setAnalysisError(client, sessionId, null),
  };
}
