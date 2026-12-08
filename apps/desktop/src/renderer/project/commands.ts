/**
 * Commands that switch the project. They apply on the start page and, with a project open, through the project menu in
 * the bar; whoever shows the result (and a failure) attaches them.
 */
import { msg } from "@lingui/core/macro";
import { defineCommands } from "../commands/index.ts";

/** Create a project, open one, open a backup as a copy. */
export const PROJECT_COMMANDS = defineCommands("app", {
  newProject: {
    label: msg({
      comment: "Command, button and menu entry: opens the system's save dialog for a new project file",
      message: "Neues Projekt…",
    }),
    keys: [],
  },
  openProject: {
    label: msg({
      comment: "Command, button and menu entry: opens the system's file dialog to choose a project file",
      message: "Projekt öffnen…",
    }),
    keys: ["Mod+O"],
    inInputs: true,
  },
  openBackup: {
    label: msg({
      comment:
        "Command, link and menu entry: lets the user choose a backup file, which is then copied and opened as a project of its own",
      message: "Sicherung als Kopie öffnen…",
    }),
    keys: [],
  },
});
