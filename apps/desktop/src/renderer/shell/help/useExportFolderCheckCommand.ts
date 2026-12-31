/** “Prüfsummen einer Ausgabe prüfen…” from anywhere: any folder with a checksum list, also one that came back from someone else. */
import { useCommand } from "../../commands/index.ts";
import { PROJECT_COMMANDS } from "../../project/index.ts";
import { useStartExportFolderCheckFunction } from "../../rooms/export/index.ts";

/** Attaches the command; it is off while a check runs. Call it once, at the root. */
export function useExportFolderCheckCommand(): void {
  const { startExportFolderCheck, isExportFolderCheckBusy } = useStartExportFolderCheckFunction();
  useCommand(PROJECT_COMMANDS.checkExportFolder, () => startExportFolderCheck(), !isExportFolderCheckBusy);
}
