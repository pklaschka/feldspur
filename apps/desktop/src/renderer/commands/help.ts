/**
 * Commands of the help that every module may run: the handbook, the sheet with all keys, the citation of Feldspur.
 * Registered here because rooms and `project` may import `commands` but not `shell`; the shell attaches the handlers.
 */
import { msg } from "@lingui/core/macro";
import { defineCommands } from "./define.ts";

/**
 * Help that is the same everywhere; all three are in the help menu at the “?” of every header
 * (`shell/help/HelpMenu.tsx`), and the shell attaches what they do (`shell/help/Help.tsx`). They live here, not in
 * `shell`, so that a room can lead to them too, such as the legend of the time axis to the handbook, without knowing
 * the shell.
 */
export const HELP_COMMANDS = defineCommands("app", {
  handbook: {
    label: msg({
      comment:
        "Command and entry in the help menu: opens the handbook (the user guide, a web page) in the system's browser",
      message: "Handbuch im Browser öffnen",
    }),
    keys: [],
  },
  keys: {
    label: msg({
      comment: "Command, entry in the help menu and heading of the sheet that lists all keyboard shortcuts",
      message: "Alle Tasten",
    }),
    keys: ["F1"],
    inInputs: true,
  },
  cite: {
    label: msg({
      comment: "Command, entry in the help menu and heading of the dialog with the citation for the app itself",
      message: "Feldspur zitieren",
    }),
    keys: [],
  },
});
