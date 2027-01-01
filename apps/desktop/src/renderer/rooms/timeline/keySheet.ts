/**
 * How the commands of the room “Zeitachse” are arranged on the sheet “Alle Tasten”: which share a row, and the headings
 * of the three tasks, whose commands are registered in scopes of their own (`commands.ts`). The design is `tasten` in
 * `docs/redesign/entwurf`.
 */
import { msg } from "@lingui/core/macro";
import type { KeySheetRow, KeySheetSectionInput, RoomKeySheetInput } from "../../commands/index.ts";
import { TIMELINE_COMMANDS } from "./commands.ts";
import { TIMELINE_TASK_IDS } from "./model/index.ts";
import { TIMELINE_TASKS } from "./tasks/index.ts";

/** The rows that tell of several of the room's commands at once, or of one in other words than its name. */
const SHARED_KEY_SHEET_ROWS: readonly KeySheetRow[] = [
  {
    commands: [TIMELINE_COMMANDS.skipBack, TIMELINE_COMMANDS.skipForward],
    coveredCommands: [TIMELINE_COMMANDS.skipFarBack, TIMELINE_COMMANDS.skipFarForward],
    label: msg({
      comment:
        "Sheet “Alle Tasten”, room “Zeitachse”, after the keys ← and →: they move the playhead one second back or on, with Shift held ten seconds; {shiftKey}: the Shift key as printed on the keyboard, “Umschalt” or “⇧”",
      message: "1 s zurück, vor. Mit {shiftKey} 10 s",
    }),
  },
  {
    commands: [TIMELINE_COMMANDS.openFileLightbox],
    label: msg({
      comment:
        "Sheet “Alle Tasten”, room “Zeitachse”, after the key F: it shows the picture or video of the selected file large, as “Groß ansehen” in its sidebar does",
      message: "Ausgewählte Datei groß ansehen (Foto, Scan, Video)",
    }),
  },
  {
    commands: [TIMELINE_COMMANDS.focusPlaybackTime],
    label: msg({
      comment:
        "Sheet “Alle Tasten”, room “Zeitachse”, after the key G: it leads to the field for a time of day, where digits and Enter move the playhead (1432 is 14:32); the field is not there while the task “Tagebuch” is open",
      message: "Zu einer Uhrzeit springen, etwa 1432, dann Enter. Nicht in der Aufgabe „Tagebuch“.",
    }),
  },
  {
    commands: [TIMELINE_COMMANDS.zoomIn, TIMELINE_COMMANDS.zoomOut],
    label: msg({
      comment:
        "Sheet “Alle Tasten”, room “Zeitachse”, after the keys + and −; while the task “Tagebuch” is open they zoom the scan instead",
      message: "Zeitachse vergrößern, verkleinern. In der Aufgabe „Tagebuch“ den Scan.",
    }),
  },
  {
    commands: [TIMELINE_COMMANDS.showClocksTask, TIMELINE_COMMANDS.showDiaryTask, TIMELINE_COMMANDS.showDecisionsTask],
    label: msg({
      comment:
        "Sheet “Alle Tasten”, room “Zeitachse”, after the keys 1, 2 and 3: each shows one of the room's three tasks, named as on their tabs",
      message: "Aufgabe: Uhren, Tagebuch, Zu entscheiden",
    }),
  },
  {
    commands: [TIMELINE_COMMANDS.showPreviousScanPage, TIMELINE_COMMANDS.showNextScanPage],
    label: msg({
      comment: "Sheet “Alle Tasten”, task “Tagebuch”, after the keys Page Up and Page Down",
      message: "Vorige, nächste Scanseite",
    }),
  },
  {
    commands: [
      TIMELINE_COMMANDS.zoomScanPageIn,
      TIMELINE_COMMANDS.zoomScanPageOut,
      TIMELINE_COMMANDS.resetScanPageZoom,
    ],
    label: msg({
      comment:
        "Sheet “Alle Tasten”, task “Tagebuch”, after the keys +, − and 0: they show the scan page larger, smaller, or whole again",
      message: "Scan vergrößern, verkleinern, ganz zeigen",
    }),
  },
  {
    commands: [TIMELINE_COMMANDS.showNextDecisionPoint, TIMELINE_COMMANDS.showPreviousDecisionPoint],
    label: msg({
      comment: "Sheet “Alle Tasten”, task “Zu entscheiden”, after the keys N and Shift N",
      message: "Nächster, voriger Punkt",
    }),
  },
];

/** The three tasks in the order of their tabs, each with the scope of its commands and its tab's name as heading. */
const TASK_SECTION_INPUTS: readonly KeySheetSectionInput[] = TIMELINE_TASK_IDS.map((taskId) => ({
  scope: `rooms/timeline/${taskId}`,
  heading: TIMELINE_TASKS[taskId].label,
}));

/** What the room “Zeitachse” says about its commands for the sheet “Alle Tasten”. */
export const TIMELINE_KEY_SHEET: RoomKeySheetInput = {
  sharedKeySheetRows: SHARED_KEY_SHEET_ROWS,
  sectionInputs: [
    ...TASK_SECTION_INPUTS,
    {
      scope: "rooms/timeline/textField",
      heading: msg({
        comment:
          "Heading on the sheet “Alle Tasten”, room “Zeitachse”: keys while the text cursor is in the title of a context item or in the reason for a decision",
        message: "In „Titel“ und „Begründung“",
      }),
    },
  ],
};
