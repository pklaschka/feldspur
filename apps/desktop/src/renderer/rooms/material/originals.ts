/**
 * The originals from the room's side: checking all of them again, searching a folder for those that are not at their
 * place, choosing the file for one. Each is an ordinary mutation that asks the main process and puts its answer into
 * the cache (the new view, how it ended). What runs meanwhile is the main process's to say; it arrives in the cache
 * through `platform` (`fileCheckRunQuery`).
 */
import { useLingui } from "@lingui/react/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { SessionView, SourceRow } from "../../../shared/api.ts";
import { errorLine } from "../../errors/index.ts";
import {
  invalidateProjectOriginals,
  FILE_CHECK_MUTATION,
  fileCheckOutcomeQuery,
  fileCheckRunQuery,
  setFileCheckOutcome,
  setSessionView,
  usePlatform,
} from "../../platform/index.ts";
import { showToast } from "../../ui/index.ts";
import { FILTERS } from "./filter.ts";

/** Whether Feldspur needs another file for this source: its original is missing, unreadable or changed. */
export const needsRelink = (row: SourceRow) => FILTERS.originalMissing(row) || FILTERS.originalChanged(row);

/**
 * Checking and searching the originals of a session.
 *
 * @param sessionId The session whose originals are meant.
 * @returns `run`: what runs on this session's originals right now (`null`: nothing); `isBusy`: some run on originals
 *   is going on or was just asked for, here or elsewhere; `outcome`: how the last run here ended, until `dismiss`;
 *   `check` and `search` start a run (a call while one runs does nothing).
 */
export function useFileCheck(sessionId: string) {
  const platform = usePlatform();
  const client = useQueryClient();
  const { data: currentRun = null } = useQuery(fileCheckRunQuery(platform));
  const { data: outcome } = useQuery(fileCheckOutcomeQuery(sessionId));
  // On the mutations, not on the calls: they also run when the room has been left meanwhile.
  const rememberFailure = (error: unknown, id: string) => setFileCheckOutcome(client, id, { kind: "failed", error });
  const forgetOutcome = (id: string) => setFileCheckOutcome(client, id, null);
  const checkMutation = useMutation({
    mutationKey: FILE_CHECK_MUTATION,
    // The check only answers with its findings; the state of every file comes with the view asked for afterwards.
    mutationFn: async (id: string) => {
      await platform.checkOriginals(id, false);
      return platform.getSession(id);
    },
    onMutate: forgetOutcome,
    onSuccess: (view, id) => {
      setSessionView(client, id, view);
      invalidateProjectOriginals(client);
      setFileCheckOutcome(client, id, { kind: "checked" });
    },
    onError: rememberFailure,
  });
  const searchMutation = useMutation({
    mutationKey: FILE_CHECK_MUTATION,
    mutationFn: (id: string) => platform.searchOriginals(id),
    onMutate: forgetOutcome,
    onSuccess: (reply, id) => {
      if (!reply) return; // the folder dialog was cancelled
      setSessionView(client, id, reply.view);
      invalidateProjectOriginals(client);
      setFileCheckOutcome(client, id, { kind: "searched", result: reply.result });
    },
    onError: rememberFailure,
  });
  // Asked from the mutation cache too: two presses in a row come before the main process has said that one runs.
  const isBusyNow = () => currentRun !== null || client.isMutating({ mutationKey: FILE_CHECK_MUTATION }) > 0;
  return {
    activeRun: currentRun?.sessionId === sessionId ? currentRun : null,
    isBusy: currentRun !== null || checkMutation.isPending || searchMutation.isPending,
    outcome,
    startCheck: () => !isBusyNow() && checkMutation.mutate(sessionId),
    startSearch: () => !isBusyNow() && searchMutation.mutate(sessionId),
    dismissOutcome: () => setFileCheckOutcome(client, sessionId, null),
  };
}

/**
 * The two ways out for one source whose original is not at its place: choosing the file in the system's file dialog
 * (it only counts with a matching checksum; otherwise the message says why not), or, for a changed file, taking it as
 * it is now as the new original. Both are steps of the history and answer with a message at the lower edge. Only the
 * rows that need it use this, so the other rows carry no mutation.
 *
 * @param sessionId The session whose view the reply replaces.
 * @returns `relink` and `acceptNewVersion`, which take the source's row; `isPending` while the dialog is open or the file is
 *   being read.
 */
export function useRelink(sessionId: string) {
  const platform = usePlatform();
  const client = useQueryClient();
  const { i18n, t } = useLingui();
  /** After a change: the session's new view, the page “Originaldateien” anew, and a message. */
  const showChange = (view: SessionView | null, text: string) => {
    if (!view) return; // the file dialog was cancelled
    setSessionView(client, sessionId, view);
    invalidateProjectOriginals(client);
    showToast({ text });
  };
  const showFailure = (error: unknown) => showToast({ text: errorLine(error, i18n) });
  const relinkMutation = useMutation({
    mutationFn: (row: SourceRow) => platform.relinkOriginal(row.id),
    onSuccess: (view, { label: fileLabel }) =>
      showChange(
        view,
        t({
          comment: "Message after choosing the original file for one source; {fileLabel}: its short label, e.g. V-04",
          message: `${fileLabel}: Original wieder verknüpft.`,
        }),
      ),
    onError: showFailure,
  });
  const acceptMutation = useMutation({
    mutationFn: (row: SourceRow) => platform.acceptOriginalVersion(row.id),
    onSuccess: (view, { label: fileLabel }) =>
      showChange(
        view,
        t({
          comment:
            "Message after taking the changed file as the new original; {fileLabel}: its short label, e.g. V-02. Undo is in the history",
          message: `${fileLabel}: Neue Fassung übernommen.`,
        }),
      ),
    onError: showFailure,
  });
  return {
    relink: (row: SourceRow) => relinkMutation.mutate(row),
    acceptNewVersion: (row: SourceRow) => acceptMutation.mutate(row),
    isPending: relinkMutation.isPending || acceptMutation.isPending,
  };
}
