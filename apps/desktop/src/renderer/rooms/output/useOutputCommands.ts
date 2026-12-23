/** Attaches what the commands of the room “Ausgabe” do while the room is open (`commands.ts`). */
import { useCommand } from "../../commands/index.ts";
import { OUTPUT_COMMANDS } from "./commands.ts";

/** What each command of the room does right now; `null`: the command does not apply (its button is greyed out). */
export interface OutputCommandHandlers {
  startExport: (() => void) | null;
  exportIntoOtherDir: (() => void) | null;
  cancelExport: (() => void) | null;
  changeOutputDir: (() => void) | null;
  showOutputDir: (() => void) | null;
  openViewer: (() => void) | null;
  copyMontageId: (() => void) | null;
  copyCitation: (() => void) | null;
  checkOutputFolder: (() => void) | null;
}

/** Does nothing; stands in for the handler of a command that does not apply. */
const doNothing = () => {};

/**
 * Attaches the handlers to the room's commands for as long as the calling component is mounted; a command whose
 * handler is `null` does not apply, so its key stays with the browser and its buttons are greyed out.
 */
export function useOutputCommands(handlers: OutputCommandHandlers): void {
  useCommand(OUTPUT_COMMANDS.startExport, handlers.startExport ?? doNothing, handlers.startExport !== null);
  useCommand(
    OUTPUT_COMMANDS.exportIntoOtherDir,
    handlers.exportIntoOtherDir ?? doNothing,
    handlers.exportIntoOtherDir !== null,
  );
  useCommand(OUTPUT_COMMANDS.cancelExport, handlers.cancelExport ?? doNothing, handlers.cancelExport !== null);
  useCommand(OUTPUT_COMMANDS.changeOutputDir, handlers.changeOutputDir ?? doNothing, handlers.changeOutputDir !== null);
  useCommand(OUTPUT_COMMANDS.showOutputDir, handlers.showOutputDir ?? doNothing, handlers.showOutputDir !== null);
  useCommand(OUTPUT_COMMANDS.openViewer, handlers.openViewer ?? doNothing, handlers.openViewer !== null);
  useCommand(OUTPUT_COMMANDS.copyMontageId, handlers.copyMontageId ?? doNothing, handlers.copyMontageId !== null);
  useCommand(OUTPUT_COMMANDS.copyCitation, handlers.copyCitation ?? doNothing, handlers.copyCitation !== null);
  useCommand(
    OUTPUT_COMMANDS.checkOutputFolder,
    handlers.checkOutputFolder ?? doNothing,
    handlers.checkOutputFolder !== null,
  );
}
