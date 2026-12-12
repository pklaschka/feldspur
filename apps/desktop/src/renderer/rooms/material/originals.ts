/**
 * The originals from the room's side: checking all of them again, searching a folder for those that are not at their
 * place, choosing the file for one. Each is an ordinary mutation that asks the main process and puts its answer into
 * the cache (the new view, how it ended). What runs meanwhile is the main process's to say; it arrives in the cache
 * through `platform` (`fileCheckRunQuery`).
 */
import { useLingui } from "@lingui/react/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { SourceRow } from "../../../shared/api.ts";
import { errorLine } from "../../errors/index.ts";
import {
  fileCheckOutcomeQuery,
  fileCheckRunQuery,
  setFileCheckOutcome,
  setSessionView,
  usePlatform,
} from "../../platform/index.ts";
import { showToast } from "../../ui/index.ts";
import { FILTERS } from "./filter.ts";

/** Key of the mutations that start a run on originals, to tell whether one was just asked for. */
const FILE_CHECK_MUTATION_KEY = ["file-check", "run"];

/** Whether Feldspur needs another file for this source: its original is missing, unreadable or changed. */
export const needsRelink = (row: SourceRow) => FILTERS.originalMissing(row) || FILTERS.originalChanged(row);

/**
 * Checking and searching the originals of a session.
 *
 * @param sessionId The session whose originals are meant.
 * @returns `activeRun`: what runs on this session's originals right now (`null`: nothing); `isBusy`: some check or search
 *   is going on or was just asked for, here or elsewhere; `outcome`: how the last one here ended, until
 *   `dismissOutcome`; `startCheck` and `startSearch` start one (a call while one runs does nothing).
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
    mutationKey: FILE_CHECK_MUTATION_KEY,
    // The check only answers with its findings; the state of every file comes with the view asked for afterwards.
    mutationFn: async (id: string) => {
      await platform.checkOriginals(id, false);
      return platform.getSession(id);
    },
    onMutate: forgetOutcome,
    onSuccess: (view, id) => {
      setSessionView(client, id, view);
      setFileCheckOutcome(client, id, { kind: "checked" });
    },
    onError: rememberFailure,
  });
  const searchMutation = useMutation({
    mutationKey: FILE_CHECK_MUTATION_KEY,
    mutationFn: (id: string) => platform.searchOriginals(id),
    onMutate: forgetOutcome,
    onSuccess: (reply, id) => {
      if (!reply) return; // the folder dialog was cancelled
      setSessionView(client, id, reply.view);
      setFileCheckOutcome(client, id, { kind: "searched", result: reply.result });
    },
    onError: rememberFailure,
  });
  // Asked from the mutation cache too: two presses in a row come before the main process has said that one runs.
  const isBusyNow = () => currentRun !== null || client.isMutating({ mutationKey: FILE_CHECK_MUTATION_KEY }) > 0;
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
 * Choosing the file for one source in the system's file dialog. It only counts with a matching checksum; otherwise the
 * message says why not. A row whose original is not at its place uses it, so the other rows carry no mutation.
 *
 * @param sessionId The session whose view the reply replaces.
 * @returns `relink`, which takes the source's row; `isPending` while the dialog is open or the file is being read.
 */
export function useRelink(sessionId: string) {
  const platform = usePlatform();
  const client = useQueryClient();
  const { i18n, t } = useLingui();
  const relink = useMutation({
    mutationFn: (row: SourceRow) => platform.relinkOriginal(row.id),
    onSuccess: (view, row) => {
      if (!view) return; // the file dialog was cancelled
      setSessionView(client, sessionId, view);
      const fileLabel = row.label;
      showToast({
        text: t({
          comment: "Message after choosing the original file for one source; {fileLabel}: its short label, e.g. V-04",
          message: `${fileLabel}: Original wieder verknüpft.`,
        }),
      });
    },
    onError: (error) => showToast({ text: errorLine(error, i18n) }),
  });
  return { relink: (row: SourceRow) => relink.mutate(row), isPending: relink.isPending };
}
