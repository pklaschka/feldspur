/**
 * What the room “Ausgabe” does on a button, link or key: the calls its parts trigger directly (`ExportRoomActions`)
 * and the handlers of its commands, chosen by the room's state.
 */
import { useLingui } from "@lingui/react/macro";
import { getHandbookSectionUrl } from "../../../shared/handbook.ts";
import type { SessionExportOverview } from "../../../shared/api.ts";
import { useErrorToast } from "../../errors/index.ts";
import { usePlatform } from "../../platform/index.ts";
import { EXPORT_DIR_GONE_TEXT } from "../../i18n/index.ts";
import { showToast } from "../../ui/index.ts";
import type { ExportRoomActions } from "./exportRoomActions.ts";
import type { ExportRoomState } from "./exportRoomState.ts";
import { useExportCommands } from "./useExportCommands.ts";
import type { useExportFolderCheck } from "./useExportFolderCheck.ts";
import type { useSessionExport } from "./useSessionExport.ts";

/** What the actions are built from. */
interface ExportRoomActionsInput {
  sessionId: string;
  exportRoomState: ExportRoomState;
  sessionExportOverview: SessionExportOverview;
  sessionExport: ReturnType<typeof useSessionExport>;
  exportFolderCheck: ReturnType<typeof useExportFolderCheck>;
  citation: string;
  chooseExportDir: () => void;
  onShowOpenWork: () => void;
}

/** The whole path of the folder the next export of the session writes; `undefined` while no folder is chosen. */
function getSessionDir(sessionExportOverview: SessionExportOverview): string | undefined {
  const { sessionExportDir, lastExport } = sessionExportOverview;
  if (lastExport) return lastExport.dir;
  if (!sessionExportDir) return undefined;
  const separator = sessionExportDir.parentDir.includes("\\") ? "\\" : "/";
  return `${sessionExportDir.parentDir}${separator}${sessionExportDir.folderName}`;
}

/** Opens what the last export of a session left on the computer; what is not there any more is said in a message. */
function useOpenLastExportFunctions(sessionId: string) {
  const { t } = useLingui();
  const platform = usePlatform();
  const showErrorToast = useErrorToast();
  const showExportDir = () =>
    void platform.showSessionExportDir(sessionId).then((isOpened) => {
      if (!isOpened) showToast({ tone: "bad", text: t(EXPORT_DIR_GONE_TEXT) });
    }, showErrorToast);
  const openViewer = () =>
    void platform.openExportFile(sessionId, "viewer").then((isOpened) => {
      if (!isOpened)
        showToast({
          tone: "bad",
          text: t`Feldspur kann den Viewer nicht öffnen. Vielleicht liegt er nicht mehr im Ordner.`,
        });
    }, showErrorToast);
  return { showExportDir, openViewer };
}

/**
 * Builds the room's actions and attaches the handlers of its commands for as long as the room is mounted.
 * “Ausgeben” (Mod+Enter) applies while nothing runs and there is something to export: never exported, stale, or after
 * a cancelled or failed export (then into the same folder again); a held export waits for the decision on its card.
 */
export function useExportRoomActions(input: ExportRoomActionsInput): ExportRoomActions {
  const { t } = useLingui();
  const platform = usePlatform();
  const showErrorToast = useErrorToast();
  const { sessionId, exportRoomState, sessionExportOverview, sessionExport, exportFolderCheck } = input;
  const { lastExport } = sessionExportOverview;
  const { showExportDir, openViewer } = useOpenLastExportFunctions(sessionId);
  const isExportBlocked = sessionExport.exportRun !== null || sessionExport.isStarting;
  const stoppedOutcome = exportRoomState.kind === "stopped" ? exportRoomState.sessionExportOutcome : null;
  const canExport =
    !isExportBlocked &&
    (exportRoomState.kind === "neverExported" ||
      exportRoomState.kind === "stale" ||
      stoppedOutcome?.kind === "cancelled" ||
      stoppedOutcome?.kind === "failed");
  const canExportElsewhere = canExport || (!isExportBlocked && exportRoomState.kind === "current");
  const copyText = (text: string) =>
    void platform.copyText(text).then(
      () =>
        showToast({
          text: t({ comment: "Said after a montage ID or citation went to the clipboard", message: "Kopiert" }),
        }),
      showErrorToast,
    );
  useExportCommands({
    startExport: canExport
      ? () =>
          sessionExport.startExport(
            stoppedOutcome?.kind === "failed" ? { targetExportDir: stoppedOutcome.targetExportDir } : {},
          )
      : null,
    exportIntoOtherDir: canExportElsewhere ? () => sessionExport.startExport({ askForOtherDir: true }) : null,
    cancelExport:
      exportRoomState.kind === "running" && !exportRoomState.exportRun.isCancelling ? sessionExport.cancelExport : null,
    changeExportDir: isExportBlocked ? null : input.chooseExportDir,
    showExportDir: lastExport ? showExportDir : null,
    openViewer: lastExport?.fileKindsInFolder.includes("viewer") ? openViewer : null,
    copyMontageId: () => copyText(sessionExportOverview.montageId),
    copyCitation: exportRoomState.kind === "current" ? () => copyText(input.citation) : null,
    checkExportFolder: exportFolderCheck.isExportFolderCheckBusy
      ? null
      : () => exportFolderCheck.startExportFolderCheck(getSessionDir(sessionExportOverview)),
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
