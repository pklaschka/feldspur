/**
 * Commands of the room “Ausgabe”. They are registered here and listed in `shell/commands.ts`; the room attaches what
 * they do while it is open (`useExportCommands.ts`). Only starting the export has a key; Esc never cancels an export.
 */
import { msg } from "@lingui/core/macro";
import { defineCommands } from "../../commands/index.ts";

/** The commands of the room: starting and cancelling the export, the export folder, what lies in it, and copying. */
export const EXPORT_COMMANDS = defineCommands("rooms/export", {
  // lingui-set comment="Command in the room “Ausgabe” (output), on the sheet “Alle Tasten” and in the command search"
  startExport: { label: msg`Ausgeben`, keys: ["Mod+Enter"], ignoresKeyRepeat: true },
  chooseOneTimeExportFolder: { label: msg`Einmalig in anderen Ordner ausgeben…`, keys: [] },
  forgetOneTimeExportFolder: { label: msg`Doch in den Ausgabeordner`, keys: [] },
  cancelExport: { label: msg`Ausgabe abbrechen`, keys: [] },
  changeExportFolder: { label: msg`Ausgabeordner ändern…`, keys: [] },
  showExportFolder: { label: msg`Ordner zeigen`, keys: [] },
  openViewer: { label: msg`Im Viewer ansehen`, keys: [] },
  copyMontageId: { label: msg`Montage-ID kopieren`, keys: [] },
  copyCitation: { label: msg`Zitat der Stelle kopieren`, keys: [] },
  checkExportFolder: { label: msg`Prüfsummen einer Ausgabe prüfen…`, keys: [] },
  // lingui-reset
});
