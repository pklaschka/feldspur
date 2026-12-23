/**
 * What the room “Ausgabe” does on a button, link or key: the calls its parts trigger directly (`OutputRoomActions`)
 * and the handlers of its commands, chosen by the room's state.
 */
import { useLingui } from "@lingui/react/macro";
import { getHandbookSectionUrl } from "../../../shared/handbook.ts";
import type { SessionOutputOverview } from "../../../shared/api.ts";
import { useErrorToast } from "../../errors/index.ts";
import { usePlatform } from "../../platform/index.ts";
import { OUTPUT_DIR_GONE_TEXT } from "../../i18n/index.ts";
import { showToast } from "../../ui/index.ts";
import type { OutputRoomActions } from "./outputRoomActions.ts";
import type { OutputRoomState } from "./outputState.ts";
import { useOutputCommands } from "./useOutputCommands.ts";
import type { useOutputFolderCheck } from "./useOutputFolderCheck.ts";
import type { useSessionExport } from "./useSessionExport.ts";

/** What the actions are built from. */
interface OutputRoomActionsInput {
  sessionId: string;
  outputRoomState: OutputRoomState;
  sessionOutputOverview: SessionOutputOverview;
  sessionExport: ReturnType<typeof useSessionExport>;
  outputFolderCheck: ReturnType<typeof useOutputFolderCheck>;
  citation: string;
  chooseOutputDir: () => void;
  onShowOpenWork: () => void;
}

/** The whole path of the folder the next export of the session writes; `undefined` while no folder is chosen. */
function getSessionDir(sessionOutputOverview: SessionOutputOverview): string | undefined {
  const { sessionOutputDir, lastExport } = sessionOutputOverview;
  if (lastExport) return lastExport.dir;
  if (!sessionOutputDir) return undefined;
  const separator = sessionOutputDir.parentDir.includes("\\") ? "\\" : "/";
  return `${sessionOutputDir.parentDir}${separator}${sessionOutputDir.folderName}`;
}

/** Opens what the last export of a session left on the computer; what is not there any more is said in a message. */
function useOpenLastExportFunctions(sessionId: string) {
  const { t } = useLingui();
  const platform = usePlatform();
  const showErrorToast = useErrorToast();
  const showOutputDir = () =>
    void platform.showSessionOutputDir(sessionId).then((isOpened) => {
      if (!isOpened) showToast({ tone: "bad", text: t(OUTPUT_DIR_GONE_TEXT) });
    }, showErrorToast);
  const openViewer = () =>
    void platform.openExportFile(sessionId, "viewer").then((isOpened) => {
      if (!isOpened)
        showToast({
          tone: "bad",
          text: t`Feldspur kann den Viewer nicht öffnen. Vielleicht liegt er nicht mehr im Ordner.`,
        });
    }, showErrorToast);
  return { showOutputDir, openViewer };
}

/**
 * Builds the room's actions and attaches the handlers of its commands for as long as the room is mounted.
 * “Ausgeben” (Mod+Enter) applies while nothing runs and there is something to export: never exported, stale, or after
 * a cancelled or failed export (then into the same folder again); a held export waits for the decision on its card.
 */
export function useOutputRoomActions(input: OutputRoomActionsInput): OutputRoomActions {
  const { t } = useLingui();
  const platform = usePlatform();
  const showErrorToast = useErrorToast();
  const { sessionId, outputRoomState, sessionOutputOverview, sessionExport, outputFolderCheck } = input;
  const { lastExport } = sessionOutputOverview;
  const { showOutputDir, openViewer } = useOpenLastExportFunctions(sessionId);
  const isExportBlocked = sessionExport.outputRun !== null || sessionExport.isStarting;
  const stoppedOutcome = outputRoomState.kind === "stopped" ? outputRoomState.sessionOutputOutcome : null;
  const canExport =
    !isExportBlocked &&
    (outputRoomState.kind === "neverExported" ||
      outputRoomState.kind === "stale" ||
      stoppedOutcome?.kind === "cancelled" ||
      stoppedOutcome?.kind === "failed");
  const canExportElsewhere = canExport || (!isExportBlocked && outputRoomState.kind === "current");
  const copyText = (text: string) =>
    void platform.copyText(text).then(
      () =>
        showToast({
          text: t({ comment: "Said after a montage ID or citation went to the clipboard", message: "Kopiert" }),
        }),
      showErrorToast,
    );
  useOutputCommands({
    startExport: canExport
      ? () =>
          sessionExport.startExport(stoppedOutcome?.kind === "failed" ? { parentDir: stoppedOutcome.parentDir } : {})
      : null,
    exportIntoOtherDir: canExportElsewhere ? () => sessionExport.startExport({ askForOtherDir: true }) : null,
    cancelExport:
      outputRoomState.kind === "running" && !outputRoomState.outputRun.isCancelling ? sessionExport.cancelExport : null,
    changeOutputDir: isExportBlocked ? null : input.chooseOutputDir,
    showOutputDir: lastExport ? showOutputDir : null,
    openViewer: lastExport?.fileKindsInFolder.includes("viewer") ? openViewer : null,
    copyMontageId: () => copyText(sessionOutputOverview.montageId),
    copyCitation: outputRoomState.kind === "current" ? () => copyText(input.citation) : null,
    checkOutputFolder: outputFolderCheck.isOutputFolderCheckBusy
      ? null
      : () => outputFolderCheck.startOutputFolderCheck(getSessionDir(sessionOutputOverview)),
  });
  return {
    startExport: sessionExport.startExport,
    dismissOutcome: sessionExport.dismissOutcome,
    copyText,
    openHandbookSection: (anchor) =>
      void platform.openCitationLink(getHandbookSectionUrl(anchor)).catch(showErrorToast),
    showOpenWork: input.onShowOpenWork,
  };
}
