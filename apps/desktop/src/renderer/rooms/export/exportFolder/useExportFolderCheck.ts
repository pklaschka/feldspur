/**
 * The check of an export folder against its checksum list: starting one, from the room “Ausgabe” (“Prüfsummen
 * einer Ausgabe prüfen…”) as from anywhere else (help and menu “Datei”), and following it in the room. The run belongs
 * to the main process (`platform/export/exportFolderCheck.ts` mirrors it), so it survives a change of room or session.
 */
import type { I18n } from "@lingui/core";
import { msg, plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useIsMutating, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import type { FolderCheck } from "../../../../shared/api/index.ts";
import { useErrorToast } from "../../../errors/index.ts";
import {
  getExportFolderCheckRunQuery,
  EXPORT_FOLDER_CHECK_MUTATION_KEY,
  setExportFolderCheckOutcome,
  usePlatform,
} from "../../../platform/index.ts";
import { showToast } from "../../../ui/index.ts";

/** By folder: takes the message about its last check away again; does nothing once that is closed. */
const dismissCheckedToastByFolder = new Map<string, () => void>();

/**
 * The check of an export folder as the room follows it.
 *
 * @returns `exportFolderCheckRun` (`null`: none runs), `cancelExportFolderCheck`, and what
 *   `useStartExportFolderCheckFunction` returns.
 */
export function useExportFolderCheck() {
  const platform = usePlatform();
  const showErrorToast = useErrorToast();
  const exportFolderCheckRun = useQuery(getExportFolderCheckRunQuery(platform)).data ?? null;
  return {
    ...useStartExportFolderCheckFunction(),
    exportFolderCheckRun,
    cancelExportFolderCheck: () => {
      if (exportFolderCheckRun && !exportFolderCheckRun.isCancelling)
        platform.cancelExportFolderCheck().catch(showErrorToast);
    },
  };
}

/**
 * The function that starts the check of an export folder, for the room and for the command “Prüfsummen einer Ausgabe
 * prüfen…”, which applies everywhere. How the check ended opens as a dialog (`ExportFolderCheckOutcomeDialog`) where
 * the person is still at the place it was started from, or in a room “Ausgabe”. Whoever has gone on to other work gets
 * a message instead, whose “Ansehen” opens the dialog right there.
 *
 * @returns `startExportFolderCheck(suggestedFolder?)` opens the system's folder dialog, at `suggestedFolder` if given;
 *   it does nothing while `isExportFolderCheckBusy`, that is while a check runs or its folder is being asked for.
 */
export function useStartExportFolderCheckFunction() {
  const { i18n } = useLingui();
  const platform = usePlatform();
  const queryClient = useQueryClient();
  const router = useRouter();
  const showErrorToast = useErrorToast();
  const exportFolderCheckRun = useQuery(getExportFolderCheckRunQuery(platform)).data ?? null;
  const startingCount = useIsMutating({ mutationKey: EXPORT_FOLDER_CHECK_MUTATION_KEY });
  const getPathname = () => router.state.location.pathname;
  const checkMutation = useMutation({
    mutationKey: EXPORT_FOLDER_CHECK_MUTATION_KEY,
    mutationFn: (job: { startPathname: string; suggestedFolder: string | undefined }) =>
      job.suggestedFolder === undefined
        ? platform.checkExportFolder()
        : platform.checkExportFolder(job.suggestedFolder),
    onMutate: () => setExportFolderCheckOutcome(queryClient, null),
    onSuccess: (folderCheck, job) => {
      // null: the folder dialog was cancelled, or the check itself.
      if (!folderCheck) return;
      // A message still standing about this folder tells what an earlier check found, which may no longer hold.
      dismissCheckedToastByFolder.get(folderCheck.folder)?.();
      const showOutcome = () => setExportFolderCheckOutcome(queryClient, { outcomeKind: "checked", folderCheck });
      if (getPathname() === job.startPathname || isExportRoomPathname(getPathname())) showOutcome();
      else showCheckedToast(folderCheck, i18n, showOutcome);
    },
    onError: (error, job) => {
      if (getPathname() === job.startPathname || isExportRoomPathname(getPathname()))
        setExportFolderCheckOutcome(queryClient, { outcomeKind: "failed", error });
      else showErrorToast(error);
    },
  });
  return {
    isExportFolderCheckBusy: exportFolderCheckRun !== null || startingCount > 0,
    startExportFolderCheck: (suggestedFolder?: string) => {
      const isBusy =
        exportFolderCheckRun !== null || queryClient.isMutating({ mutationKey: EXPORT_FOLDER_CHECK_MUTATION_KEY }) > 0;
      if (!isBusy) checkMutation.mutate({ startPathname: getPathname(), suggestedFolder });
    },
  };
}

/** How many files of a checked folder differ from its checksum list: changed or missing. */
export function countDeviatingFiles(folderCheck: FolderCheck) {
  return folderCheck.changedFileNames.length + folderCheck.missingFileNames.length;
}

/**
 * The message after a check ended while the person was at another place: “Ordner geprüft: alle 8 Dateien unverändert.”
 * or how many differ, with “Ansehen”. It stays until it is closed or the same folder has been
 * checked anew: nothing else holds the result.
 *
 * @param onShow Opens the result as a dialog.
 */
function showCheckedToast(folderCheck: FolderCheck, i18n: I18n, onShow: () => void): void {
  const deviatingFileCount = countDeviatingFiles(folderCheck);
  const listedCount = folderCheck.listedFileCount;
  const text =
    deviatingFileCount > 0
      ? msg({
          comment: "Message after an export folder was checked while another page was open; #: number of files",
          message: plural(deviatingFileCount, {
            one: "Ordner geprüft: Eine Datei weicht ab.",
            other: "Ordner geprüft: # Dateien weichen ab.",
          }),
        })
      : msg({
          comment: "Message after an export folder was checked while another page was open; #: number of files",
          message: plural(listedCount, {
            one: "Ordner geprüft: die eine Datei ist unverändert.",
            other: "Ordner geprüft: alle # Dateien unverändert.",
          }),
        });
  const dismissCheckedToast = showToast({
    tone: deviatingFileCount > 0 ? "bad" : "good",
    text: i18n._(text),
    action: {
      label: i18n._(
        msg({
          comment: "Action of the message after an export folder was checked: opens the result",
          message: "Ansehen",
        }),
      ),
      run: onShow,
    },
    persistent: true,
  });
  dismissCheckedToastByFolder.set(folderCheck.folder, dismissCheckedToast);
}

/** The address of a room “Ausgabe”; there a result always opens as a dialog. */
function isExportRoomPathname(pathname: string) {
  return /^\/session\/[^/]+\/export\/?$/.test(pathname);
}
