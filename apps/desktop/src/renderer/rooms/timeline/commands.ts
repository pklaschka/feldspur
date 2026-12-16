/**
 * Commands of the room “Zeitachse”. They are registered here and listed in `shell/commands.ts`; the room attaches what
 * they do while it is open.
 */
import { msg } from "@lingui/core/macro";
import { defineCommands } from "../../commands/index.ts";

/**
 * Playing what lies under the playhead, the legend of the axis, deleting the anchor whose card is open, and closing the
 * sidebar of the selected file.
 */
export const TIMELINE_COMMANDS = defineCommands("rooms/timeline", {
  togglePlayback: {
    label: msg({
      comment:
        "Command in the room “Zeitachse”: starts playing all recordings under the playhead, or stops when they play",
      message: "Abspielen oder anhalten",
    }),
    keys: ["Space"],
  },
  showLegend: {
    label: msg({
      comment:
        "Command in the room “Zeitachse” and entry in the help menu: opens the small sheet that explains what the shapes on the time axis mean",
      message: "Zeichenerklärung",
    }),
    keys: [],
  },
  removeAnchor: {
    label: msg({
      comment:
        "Command in the room “Zeitachse” and button on the card of an anchor: removes the anchor the card shows; can be undone",
      message: "Anker löschen",
    }),
    keys: ["Delete"],
  },
  closeFileInspector: {
    label: msg({
      comment:
        "Command in the room “Zeitachse” and button in the sidebar of the selected file: closes the sidebar, which unselects the file",
      message: "Seitenleiste schließen",
    }),
    keys: ["Escape"],
  },
});
