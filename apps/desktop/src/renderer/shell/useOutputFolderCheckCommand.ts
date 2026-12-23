/** “Ordner prüfen…” from anywhere: any folder with a checksum list, also one that came back from someone else. */
import { useCommand } from "../commands/index.ts";
import { PROJECT_COMMANDS } from "../project/index.ts";
import { useStartOutputFolderCheckFunction } from "../rooms/output/index.ts";

/** Attaches the command; it is off while a check runs. Call it once, at the root. */
export function useOutputFolderCheckCommand(): void {
  const { startOutputFolderCheck, isOutputFolderCheckBusy } = useStartOutputFolderCheckFunction();
  useCommand(PROJECT_COMMANDS.checkOutputFolder, () => startOutputFolderCheck(), !isOutputFolderCheckBusy);
}
