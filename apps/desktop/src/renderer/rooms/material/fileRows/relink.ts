/**
 * Relinking from the room's side: for one source whose original is not at its place, choosing the file or taking the
 * changed file as the new original. The reply is the session's new view, which goes into the cache.
 */
import { useLingui } from "@lingui/react/macro";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { SessionView, SourceView } from "../../../../shared/api/index.ts";
import { useErrorToast } from "../../../errors/index.ts";
import { invalidateProjectOriginals, setSessionView, usePlatform } from "../../../platform/index.ts";
import { showToast } from "../../../ui/index.ts";
import { FILTERS } from "../filter.ts";

/**
 * The two ways out for one source whose original is not at its place: choosing the file in the system's file dialog
 * (it only counts with a matching checksum; otherwise the message says why not), or, for a changed file, taking it as
 * it is now as the new original. Both are steps of the history and answer with a message at the upper edge. Only the
 * rows that need it use this, so the other rows carry no mutation.
 *
 * @param sessionId The session whose view the reply replaces.
 * @returns `relink` and `acceptNewVersion`, which take the source (`SourceView`); `isPending` while the dialog is open
 *   or the file is being read.
 */
export function useRelink(sessionId: string) {
  const platform = usePlatform();
  const queryClient = useQueryClient();
  const { t } = useLingui();
  /** After a change: the session's new view, the page “Originaldateien” anew, and a message. */
  const showChangeOutcome = (sessionView: SessionView | null, text: string) => {
    if (!sessionView) return; // the file dialog was cancelled
    setSessionView(queryClient, sessionId, sessionView);
    invalidateProjectOriginals(queryClient);
    showToast({ text });
  };
  const showErrorToast = useErrorToast();
  const relinkMutation = useMutation({
    mutationFn: (source: SourceView) => platform.relinkOriginal(source.id),
    onSuccess: (sessionView, { label: fileLabel }) =>
      showChangeOutcome(
        sessionView,
        t({
          comment: "Message after choosing the original file for one source; {fileLabel}: its short label, e.g. V-04",
          message: `${fileLabel}: Original wieder verknüpft.`,
        }),
      ),
    onError: showErrorToast,
  });
  const acceptNewVersionMutation = useMutation({
    mutationFn: (source: SourceView) => platform.acceptOriginalVersion(source.id),
    onSuccess: (sessionView, { label: fileLabel }) =>
      showChangeOutcome(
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
    relink: (source: SourceView) => relinkMutation.mutate(source),
    acceptNewVersion: (source: SourceView) => acceptNewVersionMutation.mutate(source),
    isPending: relinkMutation.isPending || acceptNewVersionMutation.isPending,
  };
}

/** Whether Feldspur needs another file for this source: its original is missing, unreadable or changed. */
export function needsRelink(source: SourceView) {
  return FILTERS.originalMissing(source) || FILTERS.originalChanged(source);
}
