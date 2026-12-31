/**
 * What the room “Ausgabe” does on a button, link or key: the calls its parts trigger directly (`ExportRoomActions`)
 * and the handlers of its commands, chosen by the room's state.
 */
import { useLingui } from "@lingui/react/macro";
import { getHandbookSectionUrl } from "../../../shared/handbook.ts";
import type {
  LastSessionExport,
  ProjectExportDefaults,
  SessionExportOverview,
  SessionExportRequest,
} from "../../../shared/api.ts";
import { useErrorToast } from "../../errors/index.ts";
import { usePlatform } from "../../platform/index.ts";
import { EXPORT_FOLDER_GONE_TEXT } from "../../i18n/index.ts";
import { showToast } from "../../ui/index.ts";
import { getSessionExportFolderPath } from "./exportFolder/sessionExportFolderPath.ts";
import { getRepeatedRequest, type ExportRoomActions } from "./exportRoomActions.ts";
import type { ExportRoomState } from "./exportRoomState.ts";
import { useExportCommands } from "./useExportCommands.ts";
import type { useExportFolderCheck } from "./exportFolder/useExportFolderCheck.ts";
import { useOneTimeExportFolderActions } from "./exportFolder/useOneTimeExportFolderActions.ts";
import type { useSessionExport } from "./useSessionExport.ts";

/** What the actions are built from. */
interface ExportRoomActionsInput {
  sessionId: string;
  exportRoomState: ExportRoomState;
  sessionExportOverview: SessionExportOverview;
  /** The export the room shows (`getShownExport`). */
  shownExport: LastSessionExport | null;
  projectExportDefaults: ProjectExportDefaults;
  sessionExport: ReturnType<typeof useSessionExport>;
  exportFolderCheck: ReturnType<typeof useExportFolderCheck>;
  citation: string;
  chooseExportFolder: () => void;
}

/**
 * Builds the room's actions and attaches the handlers of its commands for as long as the room is mounted.
 * “Ausgeben” (Mod+Enter) applies while nothing runs and there is something to export: never exported, stale, another
 * folder chosen for this one time, or after a cancelled or failed export (then into the same folder again); a held
 * export waits for the decision on its card.
 */
export function useExportRoomActions(input: ExportRoomActionsInput): ExportRoomActions {
  const { t } = useLingui();
  const platform = usePlatform();
  const showErrorToast = useErrorToast();
  const { sessionId, exportRoomState, sessionExportOverview, shownExport, sessionExport, exportFolderCheck } = input;
  const { chooseOneTimeExportFolder, forgetOneTimeExportFolder } = useOneTimeExportFolderActions(sessionId);
  const { showSessionExportFolder, showPathToFix, openViewer } = useOpenExportFunctions(sessionId);
  const isExportBlocked = sessionExport.exportRun !== null || sessionExport.isStarting;
  const stoppedOutcome = exportRoomState.roomStateKind === "stopped" ? exportRoomState.sessionExportOutcome : null;
  const canExport =
    !isExportBlocked &&
    (exportRoomState.roomStateKind === "neverExported" ||
      exportRoomState.roomStateKind === "oneTime" ||
      exportRoomState.roomStateKind === "stale" ||
      stoppedOutcome?.outcomeKind === "cancelled" ||
      stoppedOutcome?.outcomeKind === "failed");
  const isExportFolderUsed = sessionExportOverview.oneTimeExportFolder === null;
  const canExportElsewhere = canExport || (!isExportBlocked && exportRoomState.roomStateKind === "current");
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
      ? () => sessionExport.startExport(getNextRequest(exportRoomState, input.projectExportDefaults))
      : null,
    chooseOneTimeExportFolder: canExportElsewhere ? chooseOneTimeExportFolder : null,
    forgetOneTimeExportFolder: isExportBlocked || isExportFolderUsed ? null : forgetOneTimeExportFolder,
    cancelExport:
      exportRoomState.roomStateKind === "running" && !exportRoomState.exportRun.isCancelling
        ? sessionExport.cancelExport
        : null,
    // While another folder counts this one time, the bar is about that one and offers the way back instead.
    changeExportFolder: isExportBlocked || !isExportFolderUsed ? null : input.chooseExportFolder,
    showExportFolder: shownExport ? () => showSessionExportFolder(shownExport.folder) : null,
    openViewer: shownExport?.exportFileKindsInFolder.includes("viewer") ? () => openViewer(shownExport.folder) : null,
    copyMontageId: () => copyText(sessionExportOverview.montageId),
    copyCitation: exportRoomState.roomStateKind === "current" ? () => copyText(input.citation) : null,
    checkExportFolder: exportFolderCheck.isExportFolderCheckBusy
      ? null
      : () => exportFolderCheck.startExportFolderCheck(getSuggestedCheckFolder(sessionExportOverview, shownExport)),
  });
  return {
    startExport: sessionExport.startExport,
    dismissOutcome: sessionExport.dismissOutcome,
    showSessionExportFolder,
    showPathToFix,
    copyText,
    openHandbookSection: (anchor) =>
      void platform.openCitationLink(getHandbookSectionUrl(anchor)).catch(showErrorToast),
  };
}

/** Opens what an export of a session left on the computer; what is not there any more is said in a message. */
function useOpenExportFunctions(sessionId: string) {
  const { t } = useLingui();
  const platform = usePlatform();
  const showErrorToast = useErrorToast();
  const showSessionExportFolder = (folder: string) =>
    void platform.showSessionExportFolder(sessionId, folder).then((isOpened) => {
      if (!isOpened) showToast({ tone: "bad", text: t(EXPORT_FOLDER_GONE_TEXT) });
    }, showErrorToast);
  const openViewer = (folder: string) =>
    void platform.openExportFile(sessionId, folder, "viewer").then((isOpened) => {
      if (!isOpened)
        showToast({
          tone: "bad",
          text: t`Feldspur kann den Viewer nicht öffnen. Vielleicht liegt er nicht mehr im Ordner.`,
        });
    }, showErrorToast);
  const showPathToFix = () =>
    void platform.showPathToFix(sessionId).then((isShown) => {
      if (!isShown) showToast({ tone: "bad", text: t(EXPORT_FOLDER_GONE_TEXT) });
    }, showErrorToast);
  return { showSessionExportFolder, showPathToFix, openViewer };
}

/** The folder the check offers first: the one of the export shown, otherwise the one the next export writes. */
function getSuggestedCheckFolder(
  { sessionExportFolder }: SessionExportOverview,
  shownExport: LastSessionExport | null,
): string | undefined {
  if (shownExport) return shownExport.folder;
  return sessionExportFolder ? getSessionExportFolderPath(sessionExportFolder) : undefined;
}

/** What “Ausgeben” asks for: the stopped export again, the folder chosen for this one time, or simply the defaults. */
function getNextRequest(
  exportRoomState: ExportRoomState,
  projectExportDefaults: ProjectExportDefaults,
): SessionExportRequest {
  if (exportRoomState.roomStateKind === "stopped")
    return getRepeatedRequest(exportRoomState.sessionExportOutcome, projectExportDefaults);
  // The folder the room shows, named outright: whatever happens meanwhile, the export goes nowhere else.
  return exportRoomState.roomStateKind === "oneTime" ? { targetExportFolder: exportRoomState.oneTimeExportFolder } : {};
}
