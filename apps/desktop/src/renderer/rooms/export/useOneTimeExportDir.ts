/**
 * The folder a session's next export goes into this one time (“Einmalig in anderen Ordner ausgeben…”): choosing it and
 * going back to the export folder. The main process keeps it and says it in `SessionExportOverview.oneTimeExportDir`,
 * so it survives a change of room or session and a reloaded window.
 */
import { useLingui } from "@lingui/react/macro";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useErrorToast } from "../../errors/index.ts";
import { getSessionExportOutcomeQuery, getSessionExportOverviewQuery, usePlatform } from "../../platform/index.ts";
import { showToast } from "../../ui/index.ts";

/**
 * The two calls of the room.
 *
 * @returns `chooseOneTimeExportDir()` opens the system's folder dialog and starts no export;
 *   `forgetOneTimeExportDir()` lets the next export go into the export folder again.
 */
export function useOneTimeExportDir(sessionId: string) {
  const { t } = useLingui();
  const platform = usePlatform();
  const queryClient = useQueryClient();
  const showErrorToast = useErrorToast();
  const refetchOverview = () =>
    queryClient.invalidateQueries({ queryKey: getSessionExportOverviewQuery(platform, sessionId).queryKey });
  const chooseMutation = useMutation({
    mutationFn: () => platform.chooseOneTimeExportDir(sessionId),
    onSuccess: (oneTimeExportDirAnswer) => {
      if (oneTimeExportDirAnswer === "cancelled") return undefined;
      if (oneTimeExportDirAnswer === "isExportDir")
        showToast({ text: t`Das ist schon dein Ausgabeordner. Die nächste Ausgabe geht wie immer dorthin.` });
      // An export that stopped in the same folder is forgotten with the choice.
      return Promise.all([
        refetchOverview(),
        queryClient.invalidateQueries({ queryKey: getSessionExportOutcomeQuery(platform, sessionId).queryKey }),
      ]);
    },
    onError: showErrorToast,
  });
  const forgetMutation = useMutation({
    mutationFn: () => platform.forgetOneTimeExportDir(sessionId),
    onSuccess: refetchOverview,
    onError: showErrorToast,
  });
  return {
    chooseOneTimeExportDir: () => {
      if (!chooseMutation.isPending) chooseMutation.mutate();
    },
    forgetOneTimeExportDir: () => forgetMutation.mutate(),
  };
}
