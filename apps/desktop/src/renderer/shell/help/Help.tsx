/**
 * What the help menu opens: the “Alle Tasten” (all keys) sheet, the dialog “Feldspur zitieren” (cite Feldspur) and the
 * handbook. Mounted once at the root, so the commands apply on every page, the start page included, and the dialogs
 * outlive the menu that opened them.
 */
import { useState } from "react";
import { useCommand, HELP_COMMANDS, type Command } from "../../commands/index.ts";
import { useErrorToast } from "../../errors/index.ts";
import { usePlatform } from "../../platform/index.ts";
import { ExportFolderCheckOutcomeDialog } from "../../rooms/export/index.ts";
import { Citation } from "./Citation.tsx";
import { getHandbookUrl } from "./help.ts";
import { KeySheet } from "./KeySheet.tsx";
import { useOpenRoomId } from "../useOpenRoomId.ts";
import { useExportFolderCheckCommand } from "./useExportFolderCheckCommand.ts";

/** The dialogs of the help, each with the command that opens it. */
const HELP_DIALOG_COMMANDS = {
  /** “Alle Tasten” (F1): every key of the open room and of the app. */
  keySheetDialog: HELP_COMMANDS.keys,
  /** “Feldspur zitieren”: how to cite the app. */
  citationDialog: HELP_COMMANDS.cite,
} as const satisfies Record<string, Command>;

/** A dialog of the help. */
type HelpDialog = keyof typeof HELP_DIALOG_COMMANDS;

/**
 * Makes the help commands work everywhere in the app: “Handbuch im Browser öffnen” (at the section of the open
 * room), “Alle Tasten” (F1), “Prüfsummen einer Ausgabe prüfen…” and “Feldspur zitieren”. It draws the key sheet, the citation dialog or
 * the result of a checked folder while one of them is open, otherwise nothing. Mount it exactly once at the root, so
 * the commands also apply on the start page and the dialogs stay open when the help menu that opened them closes.
 */
export function Help() {
  const platform = usePlatform();
  const showErrorToast = useErrorToast();
  const room = useOpenRoomId();
  const [openHelpDialog, setOpenHelpDialog] = useState<HelpDialog | null>(null);
  useExportFolderCheckCommand();
  useCommand(HELP_DIALOG_COMMANDS.keySheetDialog, () => setOpenHelpDialog("keySheetDialog"));
  useCommand(HELP_DIALOG_COMMANDS.citationDialog, () => setOpenHelpDialog("citationDialog"));
  // The main process only opens addresses of the handbook, of doi.org and of Zenodo.
  useCommand(HELP_COMMANDS.handbook, () => platform.openCitationLink(getHandbookUrl(room)).catch(showErrorToast));
  return (
    <>
      <KeySheet open={openHelpDialog === "keySheetDialog"} onClose={() => setOpenHelpDialog(null)} />
      <Citation open={openHelpDialog === "citationDialog"} onClose={() => setOpenHelpDialog(null)} />
      <ExportFolderCheckOutcomeDialog />
    </>
  );
}
