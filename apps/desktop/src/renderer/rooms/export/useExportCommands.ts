/** Attaches what the commands of the room “Ausgabe” do while the room is open (`commands.ts`). */
import { useCommand } from "../../commands/index.ts";
import { EXPORT_COMMANDS } from "./commands.ts";

/** What each command of the room does right now; `null`: the command does not apply (its button is greyed out). */
export interface ExportCommandHandlers {
  startExport: (() => void) | null;
  chooseOneTimeExportDir: (() => void) | null;
  forgetOneTimeExportDir: (() => void) | null;
  cancelExport: (() => void) | null;
  changeExportDir: (() => void) | null;
  showExportDir: (() => void) | null;
  openViewer: (() => void) | null;
  copyMontageId: (() => void) | null;
  copyCitation: (() => void) | null;
  checkExportFolder: (() => void) | null;
}

/** Does nothing; stands in for the handler of a command that does not apply. */
const doNothing = () => {};

/**
 * Attaches the handlers to the room's commands for as long as the calling component is mounted; a command whose
 * handler is `null` does not apply, so its key stays with the browser and its buttons are greyed out.
 */
export function useExportCommands(handlers: ExportCommandHandlers): void {
  useCommand(EXPORT_COMMANDS.startExport, handlers.startExport ?? doNothing, handlers.startExport !== null);
  useCommand(
    EXPORT_COMMANDS.chooseOneTimeExportDir,
    handlers.chooseOneTimeExportDir ?? doNothing,
    handlers.chooseOneTimeExportDir !== null,
  );
  useCommand(
    EXPORT_COMMANDS.forgetOneTimeExportDir,
    handlers.forgetOneTimeExportDir ?? doNothing,
    handlers.forgetOneTimeExportDir !== null,
  );
  useCommand(EXPORT_COMMANDS.cancelExport, handlers.cancelExport ?? doNothing, handlers.cancelExport !== null);
  useCommand(EXPORT_COMMANDS.changeExportDir, handlers.changeExportDir ?? doNothing, handlers.changeExportDir !== null);
  useCommand(EXPORT_COMMANDS.showExportDir, handlers.showExportDir ?? doNothing, handlers.showExportDir !== null);
  useCommand(EXPORT_COMMANDS.openViewer, handlers.openViewer ?? doNothing, handlers.openViewer !== null);
  useCommand(EXPORT_COMMANDS.copyMontageId, handlers.copyMontageId ?? doNothing, handlers.copyMontageId !== null);
  useCommand(EXPORT_COMMANDS.copyCitation, handlers.copyCitation ?? doNothing, handlers.copyCitation !== null);
  useCommand(
    EXPORT_COMMANDS.checkExportFolder,
    handlers.checkExportFolder ?? doNothing,
    handlers.checkExportFolder !== null,
  );
}
