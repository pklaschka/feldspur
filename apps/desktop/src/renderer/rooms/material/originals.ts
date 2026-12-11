/**
 * The originals from the room's side: checking all of them again, searching a folder for those that are not at their
 * place, choosing the file for one. Running checks and searches lie in the query cache (`platform/originals.ts`), so
 * they outlive the room; what happens at the end (new view, note) is settled here once.
 */
import { useLingui } from "@lingui/react/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { OriginalsProgress, SourceRow } from "../../../shared/api.ts";
import { errorLine } from "../../errors/index.ts";
import {
  originalsOutcomeQuery,
  originalsRunQuery,
  setOriginalsOutcome,
  setOriginalsRun,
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
 * @returns `run`: what runs right now (`null`: nothing); `outcome`: how the last run ended, until `dismiss`;
 *   `check` and `search` start a run (a call while one runs does nothing).
 */
export function useOriginals(sessionId: string) {
  const platform = usePlatform();
  const client = useQueryClient();
  const { data: run } = useQuery(originalsRunQuery(sessionId));
  const { data: outcome } = useQuery(originalsOutcomeQuery(sessionId));
  // The callbacks belong to the mutations, not to the component: they also run when the room has been left meanwhile.
  const begin = (task: OriginalsProgress["phase"]) => {
    setOriginalsOutcome(client, sessionId, null);
    setOriginalsRun(client, sessionId, { task, progress: null });
    const stop = platform.onOriginalsProgress((progress) => {
      if (progress.sessionId !== sessionId) return;
      setOriginalsRun(client, sessionId, (now) => (now ? { ...now, progress } : now));
    });
    return { stop };
  };
  const end = (_result: unknown, _error: unknown, _input: unknown, context: { stop: () => void } | undefined) => {
    context?.stop();
    setOriginalsRun(client, sessionId, null);
  };
  const failed = (error: unknown) => setOriginalsOutcome(client, sessionId, { kind: "failed", error });
  const check = useMutation({
    // The check only answers with its findings; the state of every file comes with the view asked for afterwards.
    mutationFn: async () => {
      await platform.checkOriginals(sessionId, false);
      return platform.getSession(sessionId);
    },
    onMutate: () => begin("check"),
    onSettled: end,
    onSuccess: (view) => {
      setSessionView(client, sessionId, view);
      setOriginalsOutcome(client, sessionId, { kind: "checked" });
    },
    onError: failed,
  });
  const search = useMutation({
    mutationFn: () => platform.searchOriginals(sessionId),
    onMutate: () => begin("search"),
    onSettled: end,
    onSuccess: (found) => {
      if (!found) return; // the folder dialog was cancelled
      setSessionView(client, sessionId, found.view);
      setOriginalsOutcome(client, sessionId, { kind: "searched", result: found.result });
    },
    onError: failed,
  });
  const idle = () => !client.getQueryData(originalsRunQuery(sessionId).queryKey);
  return {
    run,
    outcome,
    check: () => idle() && check.mutate(),
    search: () => idle() && search.mutate(),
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
