/**
 * The file check from the room's side: checking all originals again, searching a folder for those that are not at
 * their place. Each is an ordinary mutation that asks the main process and puts its answer into
 * the cache (the new view, how it ended). What runs meanwhile is the main process's to say; it arrives in the cache
 * through `platform` (`getFileCheckRunQuery`).
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  invalidateProjectOriginals,
  FILE_CHECK_MUTATION_KEY,
  getFileCheckOutcomeQuery,
  getFileCheckRunQuery,
  setFileCheckOutcome,
  setSessionView,
  usePlatform,
} from "../../platform/index.ts";

/**
 * Checking and searching the originals of a session.
 *
 * @param sessionId The session whose originals are meant.
 * @returns `activeRun`: what runs on this session's originals right now (`null`: nothing); `isBusy`: some check or
 *   search is going on or was just asked for, here or elsewhere; `outcome`: how the last one here ended, until
 *   `dismissOutcome`; `startCheck` and `startSearch` start one (a call while one runs does nothing).
 */
export function useFileCheck(sessionId: string) {
  const platform = usePlatform();
  const queryClient = useQueryClient();
  const currentRun = useQuery(getFileCheckRunQuery(platform)).data ?? null;
  const { data: outcome } = useQuery(getFileCheckOutcomeQuery(sessionId));
  // On the mutations, not on the calls: they also run when the room has been left meanwhile.
  const rememberFailure = (error: unknown, failedSessionId: string) =>
    setFileCheckOutcome(queryClient, failedSessionId, { kind: "failed", error });
  const forgetOutcome = (outcomeSessionId: string) => setFileCheckOutcome(queryClient, outcomeSessionId, null);
  const checkMutation = useMutation({
    mutationKey: FILE_CHECK_MUTATION_KEY,
    // The check only answers with its findings; the state of every file comes with the view asked for afterwards.
    mutationFn: async (checkedSessionId: string) => {
      await platform.checkOriginals(checkedSessionId, false);
      return platform.getSession(checkedSessionId);
    },
    onMutate: forgetOutcome,
    onSuccess: (sessionView, checkedSessionId) => {
      setSessionView(queryClient, checkedSessionId, sessionView);
      invalidateProjectOriginals(queryClient);
      setFileCheckOutcome(queryClient, checkedSessionId, { kind: "checked" });
    },
    onError: rememberFailure,
  });
  const searchMutation = useMutation({
    mutationKey: FILE_CHECK_MUTATION_KEY,
    mutationFn: (searchedSessionId: string) => platform.searchOriginals(searchedSessionId),
    onMutate: forgetOutcome,
    onSuccess: (searchReply, searchedSessionId) => {
      if (!searchReply) return; // the folder dialog was cancelled
      setSessionView(queryClient, searchedSessionId, searchReply.sessionView);
      invalidateProjectOriginals(queryClient);
      setFileCheckOutcome(queryClient, searchedSessionId, {
        kind: "searched",
        originalsSearchResult: searchReply.originalsSearchResult,
      });
    },
    onError: rememberFailure,
  });
  // Asked from the mutation cache too: two presses in a row come before the main process has said that one runs.
  const isBusyNow = () => currentRun !== null || queryClient.isMutating({ mutationKey: FILE_CHECK_MUTATION_KEY }) > 0;
  return {
    activeRun: currentRun?.sessionId === sessionId ? currentRun : null,
    isBusy: currentRun !== null || checkMutation.isPending || searchMutation.isPending,
    outcome,
    startCheck: () => !isBusyNow() && checkMutation.mutate(sessionId),
    startSearch: () => !isBusyNow() && searchMutation.mutate(sessionId),
    dismissOutcome: () => forgetOutcome(sessionId),
  };
}
