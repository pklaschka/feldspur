/**
 * Collecting from the room's side: starting it, following its progress, cancelling it, and the message at the end.
 * The mutation and everything it writes into the query cache live in `platform/collecting.ts`; this file only says
 * what the room does with them.
 */
import { useLingui } from "@lingui/react/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  cancelCollecting,
  collectingQuery,
  collectMutation,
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
  const collect = useMutation(
    collectMutation(platform, client, (result) => showToast({ text: collectedText(result, i18n) })),
  );
  return {
    running,
    start: (sessionId: string, paths: string[]) => {
      // Asked from the cache, not from `running`: two drops in a row come before the next render.
      if (paths.length > 0 && !client.getQueryData(collectingQuery().queryKey)) collect.mutate({ sessionId, paths });
    },
    cancel: () => cancelCollecting(platform, client),
  };
}
