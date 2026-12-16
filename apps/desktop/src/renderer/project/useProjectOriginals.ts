/**
 * The originals of the whole project and what the page “Originaldateien” does with them: read all of them again,
 * search a folder, choose the file for one, take a changed file as the new original. Replies go straight into the
 * cache; relinking and taking a new version are steps of the project's history, so they can be undone.
 */
import { useLingui } from "@lingui/react/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { OriginalAtRisk, SessionView } from "../../shared/api.ts";
import { formatErrorLine } from "../errors/index.ts";
import {
  invalidateProjectOriginals,
  FILE_CHECK_MUTATION_KEY,
  getFileCheckRunQuery,
  getProjectOriginalsQuery,
  setProjectOriginals,
  setSessionView,
  usePlatform,
} from "../platform/index.ts";
import { showToast } from "../ui/index.ts";

/**
 * The originals of the project with the page's calls.
 *
 * @returns `originals` (undefined until the first reply) with the query's `error`; `activeRun`: a check or search
 *   over the whole project that runs, as the main process says it (`null`: none); `isBusy`: some run on originals is
 *   going on or was just asked for, here or in a room; `startCheck` and `startSearch` (a search takes the folder a table
 *   row stands for, or nothing for all originals), with `checkError` and `searchError` of their last call;
 *   `searchResult` holds what the last search came to until `dismissSearchResult`; `cancelRun` asks a running check to
 *   stop; `relink` and `acceptNewVersion` take a file at risk and answer with a message at the lower edge.
 */
export function useProjectOriginals() {
  const platform = usePlatform();
  const { data: originals, error } = useQuery(getProjectOriginalsQuery(platform));
  return { originals, error, ...useRuns(), ...useFileChanges() };
}

/** Checking and searching over the whole project; a call while any run on originals goes on does nothing. */
function useRuns() {
  const platform = usePlatform();
  const client = useQueryClient();
  const { data: currentRun = null } = useQuery(getFileCheckRunQuery(platform));
  // On the mutations, not on the calls: they also run when the page has been left meanwhile.
  const checkMutation = useMutation({
    mutationKey: FILE_CHECK_MUTATION_KEY,
    mutationFn: () => platform.checkProjectOriginals(),
    onSuccess: (checked) => setProjectOriginals(client, checked),
  });
  const searchMutation = useMutation({
    mutationKey: FILE_CHECK_MUTATION_KEY,
    mutationFn: (dir?: string) => platform.searchProjectOriginals(dir),
    onSuccess: (reply) => reply && setProjectOriginals(client, reply.originals),
  });
  // Asked from the mutation cache too: two presses in a row come before the main process has said that one runs.
  const isBusyNow = () => currentRun !== null || client.isMutating({ mutationKey: FILE_CHECK_MUTATION_KEY }) > 0;
  return {
    activeRun: currentRun?.sessionId === null ? currentRun : null,
    isBusy: currentRun !== null || checkMutation.isPending || searchMutation.isPending,
    startCheck: () => !isBusyNow() && checkMutation.mutate(),
    checkError: checkMutation.error,
    startSearch: (dir?: string) => !isBusyNow() && searchMutation.mutate(dir),
    searchError: searchMutation.error,
    searchResult: searchMutation.data?.result ?? null,
    dismissSearchResult: () => searchMutation.reset(),
    cancelRun: () => void platform.cancelFileCheckRun(),
  };
}

/** Choosing the file for one original, or taking a changed one as the new version. */
function useFileChanges() {
  const platform = usePlatform();
  const client = useQueryClient();
  const { i18n, t } = useLingui();
  /** After a change to one file: its session's view, the page anew, and a message. */
  const showChange = (sessionView: SessionView | null, text: string) => {
    if (!sessionView) return; // the file dialog was cancelled
    setSessionView(client, sessionView.session.id, sessionView);
    invalidateProjectOriginals(client);
    showToast({ text });
  };
  const showFailure = (error: unknown) => showToast({ tone: "bad", text: formatErrorLine(error, i18n) });
  const relinkMutation = useMutation({
    mutationFn: (file: OriginalAtRisk) => platform.relinkOriginal(file.sourceId),
    onSuccess: (sessionView, { label: fileLabel }) =>
      showChange(
        sessionView,
        t({
          comment: "Message after choosing the original file for one source; {fileLabel}: its short label, e.g. V-04",
          message: `${fileLabel}: Original wieder verknüpft.`,
        }),
      ),
    onError: showFailure,
  });
  const acceptMutation = useMutation({
    mutationFn: (file: OriginalAtRisk) => platform.acceptOriginalVersion(file.sourceId),
    onSuccess: (sessionView, { label: fileLabel }) =>
      showChange(
        sessionView,
        t({
          comment:
            "Message after taking the changed file as the new original; {fileLabel}: its short label, e.g. V-02. Undo is in the history",
          message: `${fileLabel}: Neue Fassung übernommen.`,
        }),
      ),
    onError: showFailure,
  });
  return {
    relink: (file: OriginalAtRisk) => relinkMutation.mutate(file),
    acceptNewVersion: (file: OriginalAtRisk) => acceptMutation.mutate(file),
  };
}
