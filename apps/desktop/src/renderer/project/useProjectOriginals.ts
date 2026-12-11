/**
 * The originals of the whole project and what the page “Originaldateien” does with them: read all of them again,
 * search a folder, choose the file for one, take a changed file as the new original. Replies go straight into the
 * cache; relinking and taking a new version are steps of the project's history, so they can be undone.
 */
import { useLingui } from "@lingui/react/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { OriginalAtRisk, SessionView } from "../../shared/api.ts";
import { errorLine } from "../errors/index.ts";
import {
  invalidateProjectOriginals,
  ORIGINALS_RUN_MUTATION,
  originalsRunQuery,
  projectOriginalsQuery,
  setProjectOriginals,
  setSessionView,
  usePlatform,
} from "../platform/index.ts";
import { showToast } from "../ui/index.ts";

/**
 * The originals of the project with the page's calls.
 *
 * @returns `originals` (undefined until the first reply) with the query's `error`; `run`: a check or search over the
 *   whole project that runs, as the main process says it (`null`: none); `busy`: some run on originals is going on or
 *   was just asked for, here or in a room; `check` and `search` (a search takes the folder a table row stands for, or
 *   nothing for all originals), each with the `error` of its last call; `search.found` holds what the last search
 *   came to until `search.dismiss`; `cancel` asks a running check to stop; `relink` and `accept` take a file at risk
 *   and answer with a message at the lower edge.
 */
export function useProjectOriginals() {
  const platform = usePlatform();
  const { data: originals, error } = useQuery(projectOriginalsQuery(platform));
  return { originals, error, ...useRuns(), ...useFileChanges() };
}

/** Checking and searching over the whole project; a call while any run on originals goes on does nothing. */
function useRuns() {
  const platform = usePlatform();
  const client = useQueryClient();
  const { data: running = null } = useQuery(originalsRunQuery(platform));
  // On the mutations, not on the calls: they also run when the page has been left meanwhile.
  const check = useMutation({
    mutationKey: ORIGINALS_RUN_MUTATION,
    mutationFn: () => platform.checkProjectOriginals(),
    onSuccess: (next) => setProjectOriginals(client, next),
  });
  const search = useMutation({
    mutationKey: ORIGINALS_RUN_MUTATION,
    mutationFn: (dir?: string) => platform.searchProjectOriginals(dir),
    onSuccess: (found) => found && setProjectOriginals(client, found.originals),
  });
  // Asked from the mutation cache too: two presses in a row come before the main process has said that one runs.
  const busy = () => running !== null || client.isMutating({ mutationKey: ORIGINALS_RUN_MUTATION }) > 0;
  return {
    run: running?.sessionId === null ? running : null,
    busy: running !== null || check.isPending || search.isPending,
    check: { start: () => !busy() && check.mutate(), error: check.error },
    search: {
      start: (dir?: string) => !busy() && search.mutate(dir),
      error: search.error,
      found: search.data?.result ?? null,
      dismiss: () => search.reset(),
    },
    cancel: () => void platform.cancelOriginalsRun(),
  };
}

/** Choosing the file for one original, or taking a changed one as the new version. */
function useFileChanges() {
  const platform = usePlatform();
  const client = useQueryClient();
  const { i18n, t } = useLingui();
  /** After a change to one file: its session's view, the page anew, and a message. */
  const changed = (view: SessionView | null, text: string) => {
    if (!view) return; // the file dialog was cancelled
    setSessionView(client, view.session.id, view);
    invalidateProjectOriginals(client);
    showToast({ text });
  };
  const failed = (error: unknown) => showToast({ text: errorLine(error, i18n) });
  const relink = useMutation({
    mutationFn: (file: OriginalAtRisk) => platform.relinkOriginal(file.sourceId),
    onSuccess: (view, { label }) =>
      changed(
        view,
        t({
          comment: "Message after choosing the original file for one source; {label}: its short label, e.g. V-04",
          message: `${label}: Original wieder verknüpft.`,
        }),
      ),
    onError: failed,
  });
  const accept = useMutation({
    mutationFn: (file: OriginalAtRisk) => platform.acceptOriginalVersion(file.sourceId),
    onSuccess: (view, { label }) =>
      changed(
        view,
        t({
          comment:
            "Message after taking the changed file as the new original; {label}: its short label, e.g. V-02. Undo is in the history",
          message: `${label}: Neue Fassung übernommen.`,
        }),
      ),
    onError: failed,
  });
  return {
    relink: (file: OriginalAtRisk) => relink.mutate(file),
    accept: (file: OriginalAtRisk) => accept.mutate(file),
  };
}
