/**
 * The folder a session's next export goes into this one time (“Einmalig in anderen Ordner ausgeben…”): choosing it and
 * going back to the export folder. The main process keeps it and says it in
 * `SessionExportOverview.oneTimeExportFolder`, so it survives a change of room or session and a reloaded window.
 */
import { useLingui } from "@lingui/react/macro";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useErrorToast } from "../../../errors/index.ts";
import { getSessionExportOutcomeQuery, getSessionExportOverviewQuery, usePlatform } from "../../../platform/index.ts";
import { showToast } from "../../../ui/index.ts";

/**
 * What the room does with the folder for one time: choosing it and giving it up again.
 *
 * @returns `chooseOneTimeExportFolder()` opens the system's folder dialog and starts no export;
 *   `forgetOneTimeExportFolder()` lets the next export go into the export folder again.
 */
export function useOneTimeExportFolderActions(sessionId: string) {
  const { t } = useLingui();
  const platform = usePlatform();
  const queryClient = useQueryClient();
  const showErrorToast = useErrorToast();
  const refetchOverview = () =>
    queryClient.invalidateQueries({ queryKey: getSessionExportOverviewQuery(platform, sessionId).queryKey });
  const chooseMutation = useMutation({
    mutationFn: () => platform.chooseOneTimeExportFolder(sessionId),
    onSuccess: (oneTimeExportFolderAnswer) => {
      if (oneTimeExportFolderAnswer === "cancelled") return undefined;
      if (oneTimeExportFolderAnswer === "isExportFolder")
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
    mutationFn: () => platform.forgetOneTimeExportFolder(sessionId),
    onSuccess: refetchOverview,
    onError: showErrorToast,
  });
  return {
    chooseOneTimeExportFolder: () => {
      if (!chooseMutation.isPending) chooseMutation.mutate();
    },
    forgetOneTimeExportFolder: () => forgetMutation.mutate(),
  };
}
