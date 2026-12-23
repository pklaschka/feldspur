/**
 * The check of an output folder against its checksum list (“Prüfsummen prüfen…”) as the room “Ausgabe” starts and
 * follows it. The run belongs to the main process (`platform/outputFolderCheck.ts` mirrors it), so it survives a
 * change of room or session; starting one is a mutation here, with its callbacks on the mutation.
 */
import type { I18n } from "@lingui/core";
import { msg, plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useIsMutating, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import type { FolderCheck } from "../../../shared/api.ts";
import { useErrorToast } from "../../errors/index.ts";
import {
  getOutputFolderCheckOutcomeQuery,
  getOutputFolderCheckRunQuery,
  OUTPUT_FOLDER_CHECK_MUTATION_KEY,
  setOutputFolderCheckOutcome,
  usePlatform,
} from "../../platform/index.ts";
import { showToast } from "../../ui/index.ts";

/** How many rooms “Ausgabe” are open right now: while one is, the result opens as a dialog there, not as a message. */
let openOutputRoomCount = 0;

/** How many files of a checked folder differ from its checksum list: changed or missing. */
export const countDeviatingFiles = (folderCheck: FolderCheck) =>
  folderCheck.changed.length + folderCheck.missing.length;

/**
 * The frame's message after a check ended while no room “Ausgabe” was open: “Ordner geprüft: alle 8 Dateien
 * unverändert.” or how many differ (then it stays until closed), with “Ansehen”.
 *
 * @param onShow Leads to the room where the result opens as a dialog.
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
    persistent: deviatingFileCount > 0,
  });
}

/**
 * The running check, how the last one ended, and the calls of the room. Whoever calls this is the room “Ausgabe”:
 * while it is mounted, a result opens as a dialog there; otherwise the frame shows a message with “Ansehen”, which
 * leads to the room of the session the check was started from.
 *
 * @returns `outputFolderCheckRun` (`null`: none runs), `outputFolderCheckOutcome` (`null`: nothing to show),
 *   `isStarting`, `startCheck(suggestedDir?)` (opens the system's folder dialog), `cancelCheck`, `closeOutcome`.
 */
export function useOutputFolderCheck(sessionId: string) {
  const { i18n } = useLingui();
  const platform = usePlatform();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const showErrorToast = useErrorToast();
  const { data: outputFolderCheckRun = null } = useQuery(getOutputFolderCheckRunQuery(platform));
  const { data: outputFolderCheckOutcome } = useQuery(getOutputFolderCheckOutcomeQuery());
  const isStarting = useIsMutating({ mutationKey: OUTPUT_FOLDER_CHECK_MUTATION_KEY }) > 0;
  // Counts this room as open while it is mounted, so the mutation's callback knows where the result shows.
  useEffect(() => {
    openOutputRoomCount += 1;
    return () => {
      openOutputRoomCount -= 1;
    };
  }, []);
  const checkMutation = useMutation({
    mutationKey: OUTPUT_FOLDER_CHECK_MUTATION_KEY,
    mutationFn: (job: { sessionId: string; suggestedDir: string | undefined }) =>
      platform.checkOutputFolder(job.suggestedDir),
    onMutate: () => setOutputFolderCheckOutcome(queryClient, null),
    onSuccess: (folderCheck, job) => {
      // null: the folder dialog was cancelled, or the check itself.
      if (!folderCheck) return;
      setOutputFolderCheckOutcome(queryClient, { kind: "checked", folderCheck });
      if (openOutputRoomCount > 0) return;
      showCheckedToast(
        folderCheck,
        i18n,
        () => void navigate({ to: "/session/$sessionId/$room", params: { sessionId: job.sessionId, room: "output" } }),
      );
    },
    onError: (error) => {
      setOutputFolderCheckOutcome(queryClient, { kind: "failed", error });
      if (openOutputRoomCount === 0) showErrorToast(error);
    },
  });
  return {
    outputFolderCheckRun,
    outputFolderCheckOutcome,
    isStarting,
    startCheck: (suggestedDir?: string) => {
      const isBusy =
        outputFolderCheckRun !== null || queryClient.isMutating({ mutationKey: OUTPUT_FOLDER_CHECK_MUTATION_KEY }) > 0;
      if (!isBusy) checkMutation.mutate({ sessionId, suggestedDir });
    },
    cancelCheck: () => {
      if (outputFolderCheckRun && !outputFolderCheckRun.isCancelling)
        platform.cancelOutputFolderCheck().catch(showErrorToast);
    },
    closeOutcome: () => setOutputFolderCheckOutcome(queryClient, null),
  };
}
