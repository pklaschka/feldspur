/**
 * The originals from the room's side: checking all of them again, searching a folder for those that are not at their
 * place, choosing the file for one. Each is an ordinary mutation that asks the main process and puts its answer into
 * the cache (the new view, how it ended). What runs meanwhile is the main process's to say; it arrives in the cache
 * through `platform` (`originalsRunQuery`).
 */
import { useLingui } from "@lingui/react/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { SourceRow } from "../../../shared/api.ts";
import { errorLine } from "../../errors/index.ts";
import {
  originalsOutcomeQuery,
  originalsRunQuery,
  setOriginalsOutcome,
  setSessionView,
  usePlatform,
} from "../../platform/index.ts";
import { showToast } from "../../ui/index.ts";
import { FILTERS } from "./filter.ts";

/** Key of the mutations that start a run on originals, to tell whether one was just asked for. */
const RUN_KEY = ["originals", "run"];

/** Whether Feldspur needs another file for this source: its original is missing, unreadable or changed. */
export const needsRelink = (row: SourceRow) => FILTERS.originalMissing(row) || FILTERS.originalChanged(row);

/**
 * Checking and searching the originals of a session.
 *
 * @param sessionId The session whose originals are meant.
 * @returns `run`: what runs on this session's originals right now (`null`: nothing); `busy`: some run on originals is
 *   going on or was just asked for, here or elsewhere; `outcome`: how the last run here ended, until `dismiss`;
 *   `check` and `search` start a run (a call while one runs does nothing).
 */
export function useOriginals(sessionId: string) {
  const platform = usePlatform();
  const client = useQueryClient();
  const { data: running = null } = useQuery(originalsRunQuery(platform));
  const { data: outcome } = useQuery(originalsOutcomeQuery(sessionId));
  // On the mutations, not on the calls: they also run when the room has been left meanwhile.
  const failed = (error: unknown, id: string) => setOriginalsOutcome(client, id, { kind: "failed", error });
  const begin = (id: string) => setOriginalsOutcome(client, id, null);
  const check = useMutation({
    mutationKey: RUN_KEY,
    // The check only answers with its findings; the state of every file comes with the view asked for afterwards.
    mutationFn: async (id: string) => {
      await platform.checkOriginals(id, false);
      return platform.getSession(id);
    },
    onMutate: begin,
    onSuccess: (view, id) => {
      setSessionView(client, id, view);
      setOriginalsOutcome(client, id, { kind: "checked" });
    },
    onError: failed,
  });
  const search = useMutation({
    mutationKey: RUN_KEY,
    mutationFn: (id: string) => platform.searchOriginals(id),
    onMutate: begin,
    onSuccess: (found, id) => {
      if (!found) return; // the folder dialog was cancelled
      setSessionView(client, id, found.view);
      setOriginalsOutcome(client, id, { kind: "searched", result: found.result });
    },
    onError: failed,
  });
  // Asked from the mutation cache too: two presses in a row come before the main process has said that one runs.
  const busy = () => running !== null || client.isMutating({ mutationKey: RUN_KEY }) > 0;
  return {
    run: running?.sessionId === sessionId ? running : null,
    busy: running !== null || check.isPending || search.isPending,
    outcome,
    check: () => !busy() && check.mutate(sessionId),
    search: () => !busy() && search.mutate(sessionId),
    dismiss: () => setOriginalsOutcome(client, sessionId, null),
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
      const label = row.label;
      showToast({
        text: t({
          comment: "Message after choosing the original file for one source; {label}: its short label, e.g. V-04",
          message: `${label}: Original wieder verknüpft.`,
        }),
      });
    },
    onError: (error) => showToast({ text: errorLine(error, i18n) }),
  });
  return { relink: (row: SourceRow) => relink.mutate(row), isPending: relink.isPending };
}
