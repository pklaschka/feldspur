/**
 * Commands of the room “Zeitachse”. They are registered here and listed in `shell/commands.ts`; the room attaches what
 * they do while it is open.
 */
import { toMilliseconds } from "@feldspur/core/time";
import { msg } from "@lingui/core/macro";
import { PLAYBACK_KEYS } from "../../../shared/playback-keys.ts";
import { defineCommands } from "../../commands/index.ts";

/** How far the arrow keys move the playhead, in ms. */
export const SKIP_DURATION_MS = toMilliseconds({ seconds: 1 });
/** How far the arrow keys move the playhead with Shift, in ms. */
export const FAR_SKIP_DURATION_MS = toMilliseconds({ seconds: 10 });

/** Position of the key that leads to the field with the time (`KeyboardEvent.code`); the field listens to it too. */
export const FOCUS_PLAYBACK_TIME_KEY_CODE = "KeyG";

/**
 * What applies in the whole room: playing what lies under the playhead (Space; F4 also in a text field), moving the
 * playhead by a second (← →, with Shift by ten), by five (F8 and F9) or to a time of day (`G`), zooming the axis (as
 * characters, so that `+` and `−` work wherever the layout or the number pad has them), the legend of the axis,
 * deleting the anchor whose card is open, closing the sidebar of the selected file, and going to one of the room's
 * tasks (`1`, `2`, `3`, in the order of the tabs; as positions, since digits lie behind Shift on some layouts).
 */
const ROOM_COMMANDS = defineCommands("rooms/timeline", {
  togglePlayback: {
    label: msg({
      comment:
        "Command in the room “Zeitachse”: starts playing all recordings under the playhead, or stops when they play",
      message: "Abspielen oder anhalten",
    }),
    keys: ["Space", ...PLAYBACK_KEYS.togglePlayback],
    // Space is typed there.
    inInputs: PLAYBACK_KEYS.togglePlayback,
    ignoresKeyRepeat: true,
  },
  skipBack: {
    label: msg({
      comment: "Command in the room “Zeitachse”: moves the playhead one second back",
      message: "1 s zurück",
    }),
    keys: ["ArrowLeft"],
  },
  skipForward: {
    label: msg({
      comment: "Command in the room “Zeitachse”: moves the playhead one second on",
      message: "1 s vor",
    }),
    keys: ["ArrowRight"],
  },
  skipFarBack: {
    label: msg({
      comment: "Command in the room “Zeitachse”: moves the playhead ten seconds back",
      message: "10 s zurück",
    }),
    keys: ["Shift+ArrowLeft"],
  },
  skipFarForward: {
    label: msg({
      comment: "Command in the room “Zeitachse”: moves the playhead ten seconds on",
      message: "10 s vor",
    }),
    keys: ["Shift+ArrowRight"],
  },
  skipFiveSecondsBack: {
    label: msg({
      comment: "Command in the room “Zeitachse”: moves the playhead five seconds back",
      message: "5 s zurück",
    }),
    keys: PLAYBACK_KEYS.skipBack,
    inInputs: true,
  },
  skipFiveSecondsForward: {
    label: msg({
      comment: "Command in the room “Zeitachse”: moves the playhead five seconds on",
      message: "5 s vor",
    }),
    keys: PLAYBACK_KEYS.skipForward,
    inInputs: true,
  },
  focusPlaybackTime: {
    label: msg({
      comment:
        "Command in the room “Zeitachse”: puts the focus into the field with the time of day under the playhead, where typing a time and Enter moves the playhead there",
      message: "Zu einer Uhrzeit springen",
    }),
    // As a position: a bare letter is refused by `defineCommands`; on QWERTZ and QWERTY it is the same key.
    keys: [`[${FOCUS_PLAYBACK_TIME_KEY_CODE}]`],
  },
  openFileLightbox: {
    label: msg({
      comment:
        "Command and button in the sidebar of a file in the room “Zeitachse”: shows the picture or video of the selected file large",
      message: "Groß ansehen",
    }),
    // As a position, like `[KeyG]`: a bare letter is refused by `defineCommands`.
    keys: ["[KeyF]"],
    ignoresKeyRepeat: true,
  },
  zoomIn: {
    label: msg({
      comment: "Command in the room “Zeitachse”: shows the time axis larger, so less time fits the width",
      message: "Zeitachse vergrößern",
    }),
    keys: ["+"],
    unshownKeys: ["="],
  },
  zoomOut: {
    label: msg({
      comment: "Command in the room “Zeitachse”: shows the time axis smaller, so more time fits the width",
      message: "Zeitachse verkleinern",
    }),
    keys: ["-"],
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
    // The card is a popover.
    appliesOverPopover: true,
  },
  closeFileInspector: {
    label: msg({
      comment:
        "Command in the room “Zeitachse” and button in the sidebar of the selected file: closes the sidebar, which unselects the file",
      message: "Seitenleiste schließen",
    }),
    keys: ["Escape"],
  },
  // lingui-set comment="Command in the room “Zeitachse”: shows one of the room's tasks in the task panel below the tracks; the task's name is the name of its tab"
  showClocksTask: { label: msg`Aufgabe „Uhren“`, keys: ["[Digit1]"] },
  showDiaryTask: { label: msg`Aufgabe „Tagebuch“`, keys: ["[Digit2]"] },
  showDecisionsTask: { label: msg`Aufgabe „Zu entscheiden“`, keys: ["[Digit3]"] },
  // lingui-reset
});

/**
 * For the task “Uhren”: accepting the suggestion of the first row of the table of clocks that waits (Enter),
 * listening to it (`H`) and setting an anchor for the first clock without a sync (`A`); see `useDeviceClockCommands`.
 */
const CLOCKS_COMMANDS = defineCommands("rooms/timeline/clocks", {
  acceptProposal: {
    label: msg({
      comment:
        "Command in the task “Uhren” of the room “Zeitachse”: accepts the suggested offset of the first clock in the table of clocks whose suggestion waits",
      message: "Vorschlag übernehmen",
    }),
    keys: ["Enter"],
    // Held down, the key would accept the suggestion of row after row.
    ignoresKeyRepeat: true,
  },
  checkProposal: {
    label: msg({
      comment:
        "Command in the task “Uhren” of the room “Zeitachse”: lets the two recordings of the first waiting suggestion in the table of clocks sound together, to check it by ear",
      message: "Vorschlag anhören",
    }),
    // As positions, like `[KeyG]`.
    keys: ["[KeyH]"],
  },
  setAnchor: {
    label: msg({
      comment:
        "Command in the task “Uhren” of the room “Zeitachse”: opens the flow that sets an anchor by hand for the first device in the table of clocks whose clock is not synced",
      message: "Anker setzen",
    }),
    keys: ["[KeyA]"],
  },
});

/**
 * For the task “Tagebuch”: paging through the scan pages, zooming the scan (`+` and `−` as characters, `0`
 * as a position), turning it, and removing the frame whose flag has the focus (Backspace; Delete is
 * the anchor's, and the flag takes it itself).
 */
const DIARY_COMMANDS = defineCommands("rooms/timeline/diary", {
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
    keys: ["+"],
    unshownKeys: ["="],
  },
  zoomScanPageOut: {
    label: msg({
      comment: "Command in the task “Tagebuch” and name of the button − above the scan: shows the scan page smaller",
      message: "Scan verkleinern",
    }),
    keys: ["-"],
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
  leaveScanPageMagnifier: {
    label: msg({
      comment:
        "Command in the task “Tagebuch”, on the key Esc while the magnifier is on: switches the round lens over the scan off, before Esc does anything else",
      message: "Lupe ausschalten",
    }),
    keys: ["Escape"],
  },
  removeDiaryEntryFrame: {
    label: msg({
      comment:
        "Command in the task “Tagebuch”: removes the frame on the scan whose flag has the keyboard focus; the last frame of an entry takes the entry with it",
      message: "Rahmen löschen",
    }),
    keys: ["Backspace"],
  },
});

/**
 * For the task “Zu entscheiden”: stepping through the decision points (`N`, Shift `N`) and storing a decision
 * (`Mod+Enter`).
 */
const DECISIONS_COMMANDS = defineCommands("rooms/timeline/decisions", {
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

/** For the text fields in which Esc keeps what was typed: the title of a context item and the reason for a decision. */
const TEXT_FIELD_COMMANDS = defineCommands("rooms/timeline/textField", {
  leaveTextField: {
    label: msg({
      comment:
        "Command in the room “Zeitachse”, on the key Esc: the text cursor leaves the field for the title of a context item or for the reason of a decision; what was typed stays, and the letter keys work again",
      message: "Textfeld verlassen, der Text bleibt",
    }),
    keys: ["Escape"],
    inInputs: true,
  },
});

/**
 * All commands of the room. Those of a task are registered in a scope of their own (`rooms/timeline/<task>`): the
 * sheet “Alle Tasten” lists them under the task's name, and `+` and `−` may zoom the scan in “Tagebuch” and the axis
 * elsewhere, since the bar with the axis' zoom is not there while “Tagebuch” is open.
 */
export const TIMELINE_COMMANDS = {
  ...ROOM_COMMANDS,
  ...CLOCKS_COMMANDS,
  ...DIARY_COMMANDS,
  ...DECISIONS_COMMANDS,
  ...TEXT_FIELD_COMMANDS,
};
