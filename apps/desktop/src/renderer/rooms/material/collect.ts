/**
 * Collecting from the room's side: starting it, following its progress and cancelling it. The state lies in the
 * query cache (`platform/collecting.ts`), so it outlives the room; what happens at the end (new view, message, note)
 * is settled here once, whichever room is open by then.
 */
import { useLingui } from "@lingui/react/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  collectingQuery,
  setCollected,
  setCollecting,
  setSessionView,
  usePlatform,
  type Collecting,
} from "../../platform/index.ts";
import { showToast } from "../../ui/index.ts";
import { collectedText } from "./collectText.ts";

/** Name of a file without its folders, for Windows and POSIX paths. */
export const fileOf = (path: string) => path.split(/[\\/]/).pop() ?? path;

/**
 * How far a collection has come, from 0 to 1, by bytes read: the checksums of large videos decide how long it takes,
 * not the number of files.
 *
 * @returns `undefined` while files are still being searched for (nobody knows yet how many there are).
 */
export function collectedShare(progress: Collecting["progress"]): number | undefined {
  if (progress?.phase !== "reading") return undefined;
  return progress.bytesTotal > 0 ? progress.bytesDone / progress.bytesTotal : progress.done / (progress.total || 1);
}

/**
 * Collecting for the room “Material” and the bar on the left.
 *
 * @returns `running`: the collection that runs (`null`: none); `start`: reads files and folders into a session, a
 *   call while one runs does nothing; `cancel`: asks the main process to stop, after which nothing is taken over.
 */
export function useCollect() {
  const platform = usePlatform();
  const client = useQueryClient();
  const { i18n } = useLingui();
  const { data: running } = useQuery(collectingQuery());
  // The callbacks belong to the mutation, not to the component: they also run when the room has been left meanwhile.
  const collect = useMutation({
    mutationFn: (job: { sessionId: string; paths: string[] }) => platform.importPaths(job.sessionId, job.paths),
    onMutate: ({ sessionId }) => {
      setCollected(client, sessionId, null);
      setCollecting(client, { sessionId, progress: null, cancelling: false });
      const stop = platform.onImportProgress((progress) =>
        setCollecting(client, (now) => (now?.sessionId === progress.sessionId ? { ...now, progress } : now)),
      );
      return { stop };
    },
    onSettled: (_result, _error, _job, context) => {
      context?.stop();
      setCollecting(client, null);
    },
    onSuccess: (result, { sessionId }) => {
      if ("cancelled" in result) return setCollected(client, sessionId, { kind: "cancelled", ...result.cancelled });
      setSessionView(client, sessionId, result.view);
      if (result.warnings.length > 0 || result.skipped)
        setCollected(client, sessionId, { kind: "done", warnings: result.warnings, skipped: result.skipped });
      showToast({ text: collectedText(result, i18n) });
    },
    onError: (error, { sessionId }) => setCollected(client, sessionId, { kind: "failed", error }),
  });
  return {
    running,
    start: (sessionId: string, paths: string[]) => {
      if (paths.length > 0 && !client.getQueryData(collectingQuery().queryKey)) collect.mutate({ sessionId, paths });
    },
    cancel: () => {
      const now = client.getQueryData(collectingQuery().queryKey);
      if (!now || now.cancelling) return;
      setCollecting(client, { ...now, cancelling: true });
      void platform.cancelImport(now.sessionId);
    },
  };
}
