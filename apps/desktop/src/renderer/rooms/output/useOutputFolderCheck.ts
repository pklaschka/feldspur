/**
 * The check of an output folder against its checksum list: starting one, from the room “Ausgabe” (“Prüfsummen
 * prüfen…”) as from anywhere else (“Ordner prüfen…”), and following it in the room. The run belongs to the main process
 * (`platform/outputFolderCheck.ts` mirrors it), so it survives a change of room or session.
 */
import type { I18n } from "@lingui/core";
import { msg, plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useIsMutating, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import type { FolderCheck } from "../../../shared/api.ts";
import { useErrorToast } from "../../errors/index.ts";
import {
  getOutputFolderCheckRunQuery,
  OUTPUT_FOLDER_CHECK_MUTATION_KEY,
  setOutputFolderCheckOutcome,
  usePlatform,
} from "../../platform/index.ts";
import { showToast } from "../../ui/index.ts";

/** How many files of a checked folder differ from its checksum list: changed or missing. */
export const countDeviatingFiles = (folderCheck: FolderCheck) =>
  folderCheck.changed.length + folderCheck.missing.length;

/**
 * The message after a check ended while the person was at another place: “Ordner geprüft: alle 8 Dateien unverändert.”
 * or how many differ, with “Ansehen”. It stays until it is closed: nothing else holds the result.
 *
 * @param onShow Opens the result as a dialog.
 */
function showCheckedToast(folderCheck: FolderCheck, i18n: I18n, onShow: () => void): void {
  const deviatingFileCount = countDeviatingFiles(folderCheck);
  const listedCount = folderCheck.listed;
  const text =
    deviatingFileCount > 0
      ? msg({
          comment: "Message after an output folder was checked while another page was open; #: number of files",
          message: plural(deviatingFileCount, {
            one: "Ordner geprüft: # Datei weicht ab.",
            other: "Ordner geprüft: # Dateien weichen ab.",
          }),
        })
      : msg({
          comment: "Message after an output folder was checked while another page was open; #: number of files",
          message: plural(listedCount, {
            one: "Ordner geprüft: die eine Datei ist unverändert.",
            other: "Ordner geprüft: alle # Dateien unverändert.",
          }),
        });
  showToast({
    tone: deviatingFileCount > 0 ? "bad" : "good",
    text: i18n._(text),
    action: {
      label: i18n._(
        msg({
          comment: "Action of the message after an output folder was checked: opens the result",
          message: "Ansehen",
        }),
      ),
      run: onShow,
    },
    persistent: true,
  });
}

/** The address of a room “Ausgabe”; there a result always opens as a dialog. */
const isOutputRoomPathname = (pathname: string) => /^\/session\/[^/]+\/output\/?$/.test(pathname);

/**
 * The function that starts the check of an output folder, for the room and for the command “Ordner prüfen…”, which
 * applies everywhere. How the check ended opens as a dialog (`OutputFolderCheckOutcomeDialog`) where the person is
 * still at the place it was started from, or in a room “Ausgabe”. Whoever has gone on to other work gets a message
 * instead, whose “Ansehen” opens the dialog right there.
 *
 * @returns `startOutputFolderCheck(suggestedDir?)` opens the system's folder dialog, at `suggestedDir` if given; it
 *   does nothing while `isOutputFolderCheckBusy`, that is while a check runs or its folder is being asked for.
 */
export function useStartOutputFolderCheckFunction() {
  const { i18n } = useLingui();
  const platform = usePlatform();
  const queryClient = useQueryClient();
  const router = useRouter();
  const showErrorToast = useErrorToast();
  const { data: outputFolderCheckRun = null } = useQuery(getOutputFolderCheckRunQuery(platform));
  const startingCount = useIsMutating({ mutationKey: OUTPUT_FOLDER_CHECK_MUTATION_KEY });
  const getPathname = () => router.state.location.pathname;
  const checkMutation = useMutation({
    mutationKey: OUTPUT_FOLDER_CHECK_MUTATION_KEY,
    mutationFn: (job: { startPathname: string; suggestedDir: string | undefined }) =>
      job.suggestedDir === undefined ? platform.checkOutputFolder() : platform.checkOutputFolder(job.suggestedDir),
    onMutate: () => setOutputFolderCheckOutcome(queryClient, null),
    onSuccess: (folderCheck, job) => {
      // null: the folder dialog was cancelled, or the check itself.
      if (!folderCheck) return;
      const showOutcome = () => setOutputFolderCheckOutcome(queryClient, { kind: "checked", folderCheck });
      if (getPathname() === job.startPathname || isOutputRoomPathname(getPathname())) showOutcome();
      else showCheckedToast(folderCheck, i18n, showOutcome);
    },
    onError: (error, job) => {
      if (getPathname() === job.startPathname || isOutputRoomPathname(getPathname()))
        setOutputFolderCheckOutcome(queryClient, { kind: "failed", error });
      else showErrorToast(error);
    },
  });
  return {
    isOutputFolderCheckBusy: outputFolderCheckRun !== null || startingCount > 0,
    startOutputFolderCheck: (suggestedDir?: string) => {
      const isBusy =
        outputFolderCheckRun !== null || queryClient.isMutating({ mutationKey: OUTPUT_FOLDER_CHECK_MUTATION_KEY }) > 0;
      if (!isBusy) checkMutation.mutate({ startPathname: getPathname(), suggestedDir });
    },
  };
}

/**
 * The check of an output folder as the room follows it.
 *
 * @returns `outputFolderCheckRun` (`null`: none runs), `cancelOutputFolderCheck`, and what
 *   `useStartOutputFolderCheckFunction` returns.
 */
export function useOutputFolderCheck() {
  const platform = usePlatform();
  const showErrorToast = useErrorToast();
  const { data: outputFolderCheckRun = null } = useQuery(getOutputFolderCheckRunQuery(platform));
  return {
    ...useStartOutputFolderCheckFunction(),
    outputFolderCheckRun,
    cancelOutputFolderCheck: () => {
      if (outputFolderCheckRun && !outputFolderCheckRun.isCancelling)
        platform.cancelOutputFolderCheck().catch(showErrorToast);
    },
  };
}
