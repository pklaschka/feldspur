/**
 * The originals of the whole project and what the page “Originaldateien” does with them: read all of them again,
 * search a folder, choose the file for one, take a changed file as the new original. Replies go straight into the
 * cache; relinking and taking a new version are steps of the project's history, so they can be undone.
 */
import { useLingui } from "@lingui/react/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { OriginalAtRisk, SessionView } from "../../../shared/api/index.ts";
import { useErrorToast } from "../../errors/index.ts";
import {
  invalidateProjectOriginals,
  FILE_CHECK_MUTATION_KEY,
  getFileCheckRunQuery,
  getProjectOriginalsQuery,
  setProjectOriginals,
  setSessionView,
  usePlatform,
} from "../../platform/index.ts";
import { showToast } from "../../ui/index.ts";

/**
 * The originals of the project with the page's calls.
 *
 * @returns `originals` (undefined until the first reply) with the query's `error`; `activeRun`: a check or search
 *   over the whole project that runs, as the main process says it (`null`: none); `isBusy`: some run on originals is
 *   going on or was just asked for, here or in a room; `startCheck` and `startSearch` (a search takes the folder a
 *   table row stands for, or nothing for all originals), with `checkError` and `searchError` of their last call;
 *   `originalsSearchResult` holds what the last search came to until `dismissSearchResult`; `cancelRun` asks a running check to
 *   stop; `relink` and `acceptNewVersion` take a file at risk and answer with a message at the upper edge;
 *   `showInFolder` shows one in the file manager, and only a failure has a message; `reloadOriginals` reads all again.
 */
export function useProjectOriginals() {
  const platform = usePlatform();
  const { data: originals, error } = useQuery(getProjectOriginalsQuery(platform));
  return { originals, error, ...useOriginalsRuns(), ...useOriginalChanges() };
}

/** Checking and searching over the whole project; a call while any run on originals goes on does nothing. */
function useOriginalsRuns() {
  const platform = usePlatform();
  const queryClient = useQueryClient();
  const showErrorToast = useErrorToast();
  const currentRun = useQuery(getFileCheckRunQuery(platform)).data ?? null;
  // On the mutations, not on the calls: they also run when the page has been left meanwhile.
  const checkOriginalsMutation = useMutation({
    mutationKey: FILE_CHECK_MUTATION_KEY,
    mutationFn: () => platform.checkProjectOriginals(),
    onSuccess: (checkedOriginals) => setProjectOriginals(queryClient, checkedOriginals),
  });
  const searchOriginalsMutation = useMutation({
    mutationKey: FILE_CHECK_MUTATION_KEY,
    mutationFn: (folderPath?: string) => platform.searchProjectOriginals(folderPath),
    onSuccess: (searchReply) => searchReply && setProjectOriginals(queryClient, searchReply.originals),
  });
  // Asked from the mutation cache too: two presses in a row come before the main process has said that one runs.
  const isBusyNow = () => currentRun !== null || queryClient.isMutating({ mutationKey: FILE_CHECK_MUTATION_KEY }) > 0;
  return {
    activeRun: currentRun?.sessionId === null ? currentRun : null,
    isBusy: currentRun !== null || checkOriginalsMutation.isPending || searchOriginalsMutation.isPending,
    startCheck: () => !isBusyNow() && checkOriginalsMutation.mutate(),
    checkError: checkOriginalsMutation.error,
    startSearch: (folderPath?: string) => !isBusyNow() && searchOriginalsMutation.mutate(folderPath),
    searchError: searchOriginalsMutation.error,
    originalsSearchResult: searchOriginalsMutation.data?.originalsSearchResult ?? null,
    dismissSearchResult: () => searchOriginalsMutation.reset(),
    cancelRun: () => platform.cancelFileCheckRun().catch(showErrorToast),
  };
}

/** Choosing the file for one original, showing it in the file manager, or taking a changed one as the new version. */
function useOriginalChanges() {
  const platform = usePlatform();
  const queryClient = useQueryClient();
  const { t } = useLingui();
  /** After a change to one file: updates its session's view, reloads the page's data, and shows a message. */
  const showOriginalChange = (sessionView: SessionView | null, text: string) => {
    if (!sessionView) return; // the file dialog was cancelled
    setSessionView(queryClient, sessionView.session.id, sessionView);
    invalidateProjectOriginals(queryClient);
    showToast({ text });
  };
  const showErrorToast = useErrorToast();
  const relinkOriginalMutation = useMutation({
    mutationFn: (file: OriginalAtRisk) => platform.relinkOriginal(file.sourceId),
    onSuccess: (sessionView, { label: fileLabel }) =>
      showOriginalChange(
        sessionView,
        t({
          comment: "Message after choosing the original file for one source; {fileLabel}: its short label, e.g. V-04",
          message: `${fileLabel}: Original wieder verknüpft.`,
        }),
      ),
    onError: showErrorToast,
  });
  const reloadOriginals = () => void invalidateProjectOriginals(queryClient);
  const showInFolderMutation = useMutation({
    mutationFn: (file: OriginalAtRisk) => platform.showSourceInFolder(file.sourceId),
    onError: (error) => {
      showErrorToast(error);
      reloadOriginals();
    },
  });
  const acceptOriginalVersionMutation = useMutation({
    mutationFn: (file: OriginalAtRisk) => platform.acceptOriginalVersion(file.sourceId),
    onSuccess: (sessionView, { label: fileLabel }) =>
      showOriginalChange(
        sessionView,
        t({
          comment:
            "Message after taking the changed file as the new original; {fileLabel}: its short label, e.g. V-02. Undo is in the history",
          message: `${fileLabel}: Neue Fassung übernommen.`,
        }),
      ),
    onError: showErrorToast,
  });
  return {
    relink: (file: OriginalAtRisk) => relinkOriginalMutation.mutate(file),
    showInFolder: (file: OriginalAtRisk) => showInFolderMutation.mutate(file),
    reloadOriginals,
    acceptNewVersion: (file: OriginalAtRisk) => acceptOriginalVersionMutation.mutate(file),
  };
}
