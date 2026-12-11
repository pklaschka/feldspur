/**
 * Commands of the room “Material”. They are registered here and listed in `shell/commands.ts`; the room attaches what
 * they do while it is open.
 */
import { msg } from "@lingui/core/macro";
import { defineCommands } from "../../commands/index.ts";

/** Collecting (the system's dialog for files, and the one for folders) and letting the chosen files go. */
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
  chooseNone: {
    label: msg({
      comment: "Command and link in the bar of chosen files: nothing is chosen afterwards",
      message: "Auswahl aufheben",
    }),
    keys: ["Escape"],
  },
});
