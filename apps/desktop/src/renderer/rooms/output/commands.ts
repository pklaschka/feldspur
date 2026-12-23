/**
 * Commands of the room “Ausgabe”. They are registered here and listed in `shell/commands.ts`; the room attaches what
 * they do while it is open (`useOutputCommands.ts`). Only starting the export has a key; Esc never cancels an export.
 */
import { msg } from "@lingui/core/macro";
import { defineCommands } from "../../commands/index.ts";

/** The commands of the room: starting and cancelling the export, the output folder, what lies in it, and copying. */
export const OUTPUT_COMMANDS = defineCommands("rooms/output", {
  // lingui-set comment="Command in the room “Ausgabe” (output), on the sheet “Alle Tasten” and in the command search"
  startExport: { label: msg`Ausgeben`, keys: ["Mod+Enter"], ignoresKeyRepeat: true },
  exportIntoOtherDir: { label: msg`In anderen Ordner ausgeben…`, keys: [] },
  cancelExport: { label: msg`Ausgabe abbrechen`, keys: [] },
  changeOutputDir: { label: msg`Ausgabeordner ändern…`, keys: [] },
  showOutputDir: { label: msg`Ordner zeigen`, keys: [] },
  openViewer: { label: msg`Im Viewer ansehen`, keys: [] },
  copyMontageId: { label: msg`Montage-ID kopieren`, keys: [] },
  copyCitation: { label: msg`Zitat der Stelle kopieren`, keys: [] },
  checkOutputFolder: { label: msg`Prüfsummen prüfen…`, keys: [] },
  // lingui-reset
});
