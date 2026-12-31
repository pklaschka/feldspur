/**
 * The audio analysis from the room's side (“Vorschläge aus den Tonspuren suchen”): starting it, following how far it
 * has come, cancelling it, and what it says at the end. The room asks the main process like for any other change (a
 * mutation here) and puts the answer into the cache.
 */
import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { restoreFromWire } from "@feldspur/core/errors";
import {
  getAnalysisErrorQuery,
  getAnalysisRunQuery,
  invalidateEnvelopes,
  type Platform,
  setAnalysisError,
  setSessionView,
  usePlatform,
} from "../../../../platform/index.ts";
import { useErrorToast } from "../../../../errors/index.ts";
import { showToast } from "../../../../ui/index.ts";
import { getAnchorSearchIssueMessage } from "./anchorSearchIssueMessage.ts";
import { findDeviceProposal } from "../../../../model/index.ts";

/** What the main process answers when a run has ended. */
type AnalysisResult = Awaited<ReturnType<Platform["analyze"]>>;

/** Names the mutation in the cache, so that a second start can see the first before any report has come back. */
const ANALYSIS_MUTATION_KEY = ["rooms/timeline", "analysis"] as const;

/**
 * The audio analysis for the task panel: asks the main process to compare the session's audio tracks and puts its
 * answer into the cache (the new view with the suggestions, what went wrong). At its end it says at the upper edge how
 * many suggestions wait now, why the search could not find any (`anchorSearchIssue`), or that it was cancelled. What
 * runs meanwhile is the main process's to say; it arrives in the cache through `platform`.
 *
 * @param sessionId The session whose audio tracks are compared.
 * @returns `currentRun`: the run, whichever session it belongs to (`null`: none); `start`: starts a run, a call while one
 *   runs does nothing; `cancel`: asks the main process to stop, what is analysed until then stays. What went wrong:
 *   `useAnalysisError`.
 */
export function useAnalysis(sessionId: string) {
  const platform = usePlatform();
  const client = useQueryClient();
  const showAnalysisResult = useShowAnalysisResultFunction();
  const showErrorToast = useErrorToast();
  const currentRun = useQuery(getAnalysisRunQuery(platform)).data ?? null;
  const analysisMutation = useMutation({
    mutationKey: ANALYSIS_MUTATION_KEY,
    mutationFn: (analyzedSessionId: string) => platform.analyze(analyzedSessionId),
    // On the mutation, not on the call: they also run when the room that started it has been left meanwhile.
    onMutate: (analyzedSessionId) => setAnalysisError(client, analyzedSessionId, null),
    onSuccess: (result, analyzedSessionId) => {
      setSessionView(client, analyzedSessionId, result.sessionView);
      // What went wrong before a run was cancelled is not told: the person stopped it.
      if (!result.cancelled)
        setAnalysisError(client, analyzedSessionId, result.failed ? restoreFromWire(result.failed) : null);
      showAnalysisResult(result);
    },
    onError: (analysisError, analyzedSessionId) => setAnalysisError(client, analyzedSessionId, analysisError),
    // Also after a cancelled or failed run: what was analysed until then is stored, with its envelope.
    onSettled: (_result, _error, analyzedSessionId) => invalidateEnvelopes(client, analyzedSessionId),
  });
  return {
    currentRun,
    start: () => {
      // Asked from the mutation cache too: two clicks in a row come before the main process has said that one runs.
      const isBusy = currentRun !== null || client.isMutating({ mutationKey: ANALYSIS_MUTATION_KEY }) > 0;
      if (!isBusy) analysisMutation.mutate(sessionId);
    },
    cancel: () => {
      if (currentRun && !currentRun.cancelling) platform.cancelAnalyze(currentRun.sessionId).catch(showErrorToast);
    },
  };
}

/**
 * What went wrong in the last run of the audio analysis for a session, wherever it was started.
 *
 * @returns `error`: `null` for nothing; `dismissError`: takes the note about it away until the next run.
 */
export function useAnalysisError(sessionId: string) {
  const client = useQueryClient();
  const { data: error } = useQuery(getAnalysisErrorQuery(sessionId));
  return { error, dismissError: () => setAnalysisError(client, sessionId, null) };
}

/** Gives the function that says in a toast what a run of the analysis came to. */
function useShowAnalysisResultFunction() {
  const { i18n, t } = useLingui();
  return (result: AnalysisResult) => {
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
    if (result.anchorSearchIssue) {
      const text = i18n._(getAnchorSearchIssueMessage(result.anchorSearchIssue, result.sessionView, i18n.locale));
      showToast({ tone: "info", text });
      return;
    }
    // One suggestion per clock counts, as in the table; the search finds one per recording.
    const proposalCount = result.sessionView.devices.filter(
      (device) => findDeviceProposal(device, result.sessionView) !== null,
    ).length;
    showToast({
      text: t({
        comment: "Toast after the audio tracks were compared; {proposalCount}: suggestions that wait in the table",
        message: plural(proposalCount, {
          0: "Tonspuren verglichen: kein Vorschlag.",
          one: "Tonspuren verglichen: ein Vorschlag.",
          other: "Tonspuren verglichen: # Vorschläge.",
        }),
      }),
    });
  };
}
