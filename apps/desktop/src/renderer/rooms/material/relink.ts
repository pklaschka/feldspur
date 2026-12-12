/**
 * Relinking from the room's side: choosing the file for one source whose original is not at its place. The reply is
 * the session's new view, which goes into the cache.
 */
import { useLingui } from "@lingui/react/macro";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { SourceRow } from "../../../shared/api.ts";
import { errorLine } from "../../errors/index.ts";
import { setSessionView, usePlatform } from "../../platform/index.ts";
import { showToast } from "../../ui/index.ts";
import { FILTERS } from "./filter.ts";

/** Whether Feldspur needs another file for this source: its original is missing, unreadable or changed. */
export const needsRelink = (row: SourceRow) => FILTERS.originalMissing(row) || FILTERS.originalChanged(row);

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
