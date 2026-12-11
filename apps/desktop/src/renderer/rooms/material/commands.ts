/**
 * Commands of the room “Material”. They are registered here and listed in `shell/commands.ts`; the room attaches what
 * they do while it is open.
 */
import { msg } from "@lingui/core/macro";
import { defineCommands } from "../../commands/index.ts";

/**
 * Collecting (the system's dialog for files, and the one for folders), letting the chosen files go, and the originals:
 * checking all of them again, searching a folder for those that are not at their place.
 */
export const MATERIAL_COMMANDS = defineCommands("rooms/material", {
  collectFiles: {
    label: msg({
      comment:
        "Command, button and menu entry: opens the system's dialog to choose files that are read into the session",
      message: "Dateien einsammeln…",
    }),
    keys: [],
  },
  collectFolders: {
    label: msg({
      comment:
        "Command, button and menu entry: opens the system's dialog to choose folders whose files are read into the session",
      message: "Ordner einsammeln…",
    }),
    keys: [],
  },
  checkOriginals: {
    label: msg({
      comment:
        "Command and button in the room “Material”: reads every original file of the session again and compares size and checksum with collecting",
      message: "Originale prüfen",
    }),
    keys: [],
  },
  searchOriginals: {
    label: msg({
      comment:
        "Command and button: opens the system's dialog to choose a folder in which Feldspur looks for original files that are missing or changed",
      message: "Originale suchen…",
    }),
    keys: [],
  },
  chooseNone: {
    label: msg({
      comment: "Command and link in the bar of chosen files: nothing is chosen afterwards",
      message: "Auswahl aufheben",
    }),
    keys: ["Escape"],
  },
});
