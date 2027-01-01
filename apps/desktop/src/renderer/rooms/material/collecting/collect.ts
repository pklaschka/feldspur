/**
 * Collecting from the room's side: starting it, following its progress, cancelling it, and the message at the end.
 * The room asks the main process like for any other change (a mutation here) and puts the answer into the cache.
 */
import { useLingui } from "@lingui/react/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { PickKind } from "../../../../shared/api/index.ts";
import { useErrorToast } from "../../../errors/index.ts";
import { getCollectingQuery, setCollected, setSessionView, usePlatform } from "../../../platform/index.ts";
import { showToast } from "../../../ui/index.ts";
import { formatCollectedText } from "./collectText.ts";

/** Names the mutation in the cache, so that a second start can see the first before any report has come back. */
const COLLECT_KEY = ["rooms/material", "collect"] as const;

/**
 * Collecting for the room “Material” and the bar on the left: asks the main process to read files into a session and
 * puts its answer into the cache (the new view, how it ended). What runs meanwhile is the main process's to say; it
 * arrives in the cache through `platform`.
 *
 * @returns `collectingRun`: the collecting run (`null`: none); `startCollecting`: reads files and folders into a
 *   session, a call while one runs does nothing; `pickAndCollect`: asks for files or folders in the system's dialog and
 *   starts with them (a failing dialog says so at the upper edge); `cancelCollecting`: asks the main process to stop,
 *   after which nothing is taken over.
 */
export function useCollect() {
  const platform = usePlatform();
  const queryClient = useQueryClient();
  const { i18n } = useLingui();
  const showErrorToast = useErrorToast();
  const collectingRun = useQuery(getCollectingQuery(platform)).data ?? null;
  const collectMutation = useMutation({
    mutationKey: COLLECT_KEY,
    mutationFn: (job: { sessionId: string; paths: string[] }) => platform.importPaths(job.sessionId, job.paths),
    // On the mutation, not on the call: they also run when the room that started it has been left meanwhile.
    onMutate: ({ sessionId }) => setCollected(queryClient, sessionId, null),
    onSuccess: (result, { sessionId }) => {
      if ("cancelled" in result)
        return setCollected(queryClient, sessionId, { kind: "cancelled", ...result.cancelled });
      setSessionView(queryClient, sessionId, result.sessionView);
      const { warnings, skipped, skippedPaths, otherDates } = result;
      setCollected(queryClient, sessionId, { kind: "done", warnings, skipped, skippedPaths, otherDates });
      showToast({ text: formatCollectedText(result, i18n) });
    },
    onError: (error, { sessionId }) => setCollected(queryClient, sessionId, { kind: "failed", error }),
  });
  const startCollecting = (sessionId: string, paths: string[]) => {
    // Asked from the mutation cache too: two drops in a row come before the main process has said that one runs.
    const isBusy = collectingRun !== null || queryClient.isMutating({ mutationKey: COLLECT_KEY }) > 0;
    if (paths.length > 0 && !isBusy) collectMutation.mutate({ sessionId, paths });
  };
  return {
    collectingRun,
    startCollecting,
    pickAndCollect: (sessionId: string, pickKind: PickKind) =>
      void platform.pickFiles(pickKind).then((paths) => startCollecting(sessionId, paths), showErrorToast),
    cancelCollecting: () => {
      if (collectingRun && !collectingRun.cancelling)
        platform.cancelImport(collectingRun.sessionId).catch(showErrorToast);
    },
  };
}
