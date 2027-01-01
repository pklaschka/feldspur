/**
 * The command “Einsatzdaten…”, which a room may run too: registered here because rooms may import `commands` but not
 * `project`, which attaches what it does (`project/sessionDetails/SessionActions.tsx`).
 */
import { msg } from "@lingui/core/macro";
import { defineCommands } from "./define.ts";

/** Edit the details of the open session. Part of `SESSION_COMMANDS` (`project/commands.ts`) with its other commands. */
export const SESSION_DETAILS_COMMANDS = defineCommands("app", {
  sessionDetails: {
    label: msg({
      comment: "Command, button and menu entry: opens the dialog with a session's date, place and time zone",
      message: "Einsatzdaten…",
    }),
    keys: [],
  },
});
