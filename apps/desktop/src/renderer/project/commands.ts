/**
 * Commands that switch the project or concern its export as a whole, and commands for its sessions. Those that switch
 * apply on the start page and, with a project open, through the project menu in the bar; whoever shows the result (and
 * a failure) attaches them. Exporting all sessions is attached by the project overview, checking a folder by the help
 * of the frame. The session commands are attached by `SessionActions.tsx`: creating one applies in every open project,
 * the other three act on the open session.
 */
import { msg } from "@lingui/core/macro";
import { defineCommands, getShowInFolderLabel, SESSION_DETAILS_COMMANDS } from "../commands/index.ts";

/** Create a project, open one, show its file in the file manager, open a backup as a copy; export all sessions, check an export folder. */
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
  showProjectInFolder: {
    // “Im Finder zeigen”: in the project menu and the menu “Datei”, where it can only mean the project file.
    label: getShowInFolderLabel(),
    keys: [],
  },
  exportAllSessions: {
    label: msg({
      comment: "Command, main button of the project overview and menu entry: opens a dialog to choose which sessions",
      message: "Alle Einsätze ausgeben…",
    }),
    keys: [],
  },
  checkExportFolder: {
    label: msg({
      comment:
        "Command and entry of the help menu and the menu “Datei”: asks for the folder of any export and compares its files with the checksum list (manifest-sha256.txt) in it",
      message: "Prüfsummen einer Ausgabe prüfen…",
    }),
    keys: [],
  },
});

/** Create a session; edit, rename and delete the open one. */
export const SESSION_COMMANDS = {
  ...SESSION_DETAILS_COMMANDS,
  ...defineCommands("app", {
    newSession: {
      label: msg({
        comment:
          "Command, button and menu entry: creates a session (one day in the field) and opens it with its name to type in the header",
        message: "Neuer Einsatz",
      }),
      keys: ["Mod+Shift+N"],
      inInputs: true,
    },
    renameSession: {
      label: msg({
        comment: "Command and menu entry: turns the open session's name in the header into a text field",
        message: "Einsatz umbenennen",
      }),
      keys: ["F2"],
    },
    deleteSession: {
      label: msg({
        comment: "Command and menu entry: asks whether to remove the session from the project",
        message: "Einsatz löschen…",
      }),
      keys: [],
    },
  }),
};
