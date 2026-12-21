/**
 * Commands of the room “Zeitachse”. They are registered here and listed in `shell/commands.ts`; the room attaches what
 * they do while it is open.
 */
import { msg } from "@lingui/core/macro";
import { defineCommands } from "../../commands/index.ts";

/**
 * Playing what lies under the playhead, the legend of the axis, deleting the anchor whose card is open, closing the
 * sidebar of the selected file, and going to one of the room's tasks (`1`, `2`, `3`, in the order of the tabs; as
 * positions, since digits lie behind Shift on some layouts). For the task “Tagebuch”: paging through the scan pages,
 * zooming the scan (as positions: the keys that carry `+`, `−` and `0` on a US keyboard), turning it, and removing the
 * frame whose flag has the focus (Backspace; Delete is the anchor's, and the flag takes it itself). For the task “Zu
 * entscheiden”: stepping through the decision points (`N`, Shift `N`) and storing a decision (`Mod+Enter`).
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
  // lingui-set comment="Command in the room “Zeitachse”: shows one of the room's tasks in the task panel below the
  // tracks; the task's name is the name of its tab"
  showClocksTask: { label: msg`Aufgabe „Uhren“`, keys: ["[Digit1]"] },
  showDiaryTask: { label: msg`Aufgabe „Tagebuch“`, keys: ["[Digit2]"] },
  showDecisionsTask: { label: msg`Aufgabe „Zu entscheiden“`, keys: ["[Digit3]"] },
  // lingui-reset
  showPreviousScanPage: {
    label: msg({
      comment:
        "Command in the task “Tagebuch” and name of the button ‹ above the scan: shows the scan page before this one",
      message: "Vorige Scanseite",
    }),
    keys: ["PageUp"],
    inInputs: true,
  },
  showNextScanPage: {
    label: msg({
      comment:
        "Command in the task “Tagebuch” and name of the button › above the scan: shows the scan page after this one",
      message: "Nächste Scanseite",
    }),
    keys: ["PageDown"],
    inInputs: true,
  },
  zoomScanPageIn: {
    label: msg({
      comment: "Command in the task “Tagebuch” and name of the button + above the scan: shows the scan page larger",
      message: "Scan vergrößern",
    }),
    keys: ["[Equal]"],
  },
  zoomScanPageOut: {
    label: msg({
      comment: "Command in the task “Tagebuch” and name of the button − above the scan: shows the scan page smaller",
      message: "Scan verkleinern",
    }),
    keys: ["[Minus]"],
  },
  resetScanPageZoom: {
    label: msg({
      comment: "Command in the task “Tagebuch”: shows the whole scan page again after zooming in",
      message: "Ganze Scanseite zeigen",
    }),
    keys: ["[Digit0]"],
  },
  rotateScanPage: {
    label: msg({
      comment:
        "Command in the task “Tagebuch” and button above the scan: turns the scan page shown a quarter turn clockwise",
      message: "Scan um 90° drehen",
    }),
    keys: [],
  },
  toggleScanPageMagnifier: {
    label: msg({
      comment:
        "Command in the task “Tagebuch”: switches the magnifier on or off, a round lens that shows the spot of the scan under the pointer twice as large",
      message: "Lupe",
    }),
    // As a position: a bare letter is refused by `defineCommands`; on QWERTZ and QWERTY it is the same key.
    keys: ["[KeyL]"],
  },
  removeDiaryEntryFrame: {
    label: msg({
      comment:
        "Command in the task “Tagebuch”: removes the frame on the scan whose flag has the keyboard focus; the last frame of an entry takes the entry with it",
      message: "Rahmen löschen",
    }),
    keys: ["Backspace"],
  },
  showNextDecisionPoint: {
    label: msg({
      comment:
        "Command and button in the task “Zu entscheiden” of the room “Zeitachse”: selects the next decision point that waits for a decision",
      message: "Nächster Punkt",
    }),
    keys: ["[KeyN]"],
  },
  showPreviousDecisionPoint: {
    label: msg({
      comment:
        "Command in the task “Zu entscheiden” of the room “Zeitachse”: selects the previous decision point that waits for a decision",
      message: "Voriger Punkt",
    }),
    keys: ["Shift+[KeyN]"],
  },
  recordDecision: {
    label: msg({
      comment:
        "Command in the task “Zu entscheiden” of the room “Zeitachse”: stores the decision on the decision point shown (or confirms its uncertain place) and goes on to the next decision point",
      message: "Festhalten und weiter",
    }),
    keys: ["Mod+Enter"],
    // The reason is typed in a text field right above the button; the key holds there too.
    inInputs: true,
    // Held down, the key would store decision point after decision point (bestandsliste: “Gehaltenes Strg Enter
    // bestätigt nur einmal”).
    ignoresKeyRepeat: true,
  },
});
