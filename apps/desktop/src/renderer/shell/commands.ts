/**
 * Commands that apply everywhere, and the list of all registered commands of the app. Each module registers its
 * commands itself (`commands.ts` in the module); here the lists come together so their keys are bound to the window
 * once (`App.tsx`) and the layout test (`apps/desktop/test/commands-layouts.test.ts`) sees all of them.
 */
import { msg } from "@lingui/core/macro";
import {
  defineCommands,
  HELP_COMMANDS,
  type Command,
  type IntendedKeySharing,
  type KeySheetRow,
} from "../commands/index.ts";
import { PROJECT_COMMANDS, SESSION_COMMANDS } from "../project/index.ts";
import { MATERIAL_COMMANDS } from "../rooms/material/index.ts";
import { EXPORT_COMMANDS } from "../rooms/export/index.ts";
import { PREVIEW_COMMANDS } from "../rooms/preview/index.ts";
import { TIMELINE_COMMANDS } from "../rooms/timeline/index.ts";
import { TRANSCRIPTION_COMMANDS } from "../rooms/transcription/index.ts";
import { ROOMS } from "./rooms.ts";

/**
 * “Rückgängig” (undo) sits as a character on Z, “Wiederholen” (redo) on Shift Z (Zuri, 02.12.2026: muscle memory on
 * German as well as US keyboards). Whoever can undo something attaches the handler; until then the key stays with the
 * text field.
 */
export const EDIT_COMMANDS = defineCommands("app", {
  undo: { label: msg({ comment: "Command: reverts the last change", message: "Rückgängig" }), keys: ["Mod+Z"] },
  redo: {
    label: msg({ comment: "Command: restores the reverted change (redo)", message: "Wiederholen" }),
    keys: ["Mod+Shift+Z"],
    extraKeys: { windows: ["Mod+Y"], linux: ["Mod+Y"] },
  },
});

/** One command per room that opens it: Mod and the digit key at its place in the bar (as a position). */
export const ROOM_COMMANDS: Readonly<Record<string, Command>> = defineCommands(
  "app",
  Object.fromEntries(
    ROOMS.map((room, roomIndex) => [
      `room.${room.id}`,
      { label: room.label, keys: [`Mod+[Digit${roomIndex + 1}]`], inInputs: true },
    ]),
  ),
);

/** Commands that lead somewhere from anywhere in an open project. */
export const NAV_COMMANDS = defineCommands("app", {
  overview: {
    label: msg({
      comment: "Command and entry in the bar on the left: opens the project overview",
      message: "Übersicht",
    }),
    keys: ["Mod+[Digit0]"],
    inInputs: true,
  },
  search: {
    label: msg({ comment: "Command and button in the header: opens the search", message: "Suchen" }),
    keys: ["Mod+K"],
    inInputs: true,
  },
  toggleOpenWorkSheet: {
    label: msg({
      comment: "Command and key sheet entry: opens and closes the list “Offen” of the session in the header",
      message: "Liste „Offen“",
    }),
    keys: ["F6"],
    inInputs: true,
  },
  // With Shift so the letter arrives as itself on every system (on the Mac, Option and a letter types a symbol).
  messages: {
    label: msg({
      comment: "Command: moves keyboard focus to the short messages at the upper edge (toasts)",
      message: "Zu den Meldungen springen",
    }),
    keys: ["Mod+Shift+M"],
    inInputs: true,
  },
});

/**
 * How the commands that apply everywhere are listed on the sheet “Alle Tasten”: the five rooms in one row (Mod 1 … Mod
 * 5), undo and redo in one, and the sheet itself as “Diese Übersicht”.
 */
export const SHARED_APP_KEY_SHEET_ROWS: readonly KeySheetRow[] = [
  { commands: Object.values(ROOM_COMMANDS), isKeySeries: true },
  { commands: [EDIT_COMMANDS.undo, EDIT_COMMANDS.redo] },
  {
    commands: [HELP_COMMANDS.keys],
    label: msg({
      comment: "Sheet “Alle Tasten”, after the key F1, which opens this very sheet",
      message: "Diese Übersicht",
    }),
  },
];

/** All registered commands of the app. When a module registers commands, its list is added here. */
export const ALL_COMMANDS: readonly Command[] = [
  ...Object.values(EDIT_COMMANDS),
  ...Object.values(ROOM_COMMANDS),
  ...Object.values(NAV_COMMANDS),
  ...Object.values(HELP_COMMANDS),
  ...Object.values(PROJECT_COMMANDS),
  ...Object.values(SESSION_COMMANDS),
  ...Object.values(MATERIAL_COMMANDS),
  ...Object.values(TIMELINE_COMMANDS),
  ...Object.values(TRANSCRIPTION_COMMANDS),
  ...Object.values(PREVIEW_COMMANDS),
  ...Object.values(EXPORT_COMMANDS),
];

/**
 * The commands that share a key with a command of the room they are a part of. `findConflicts` reports every other such
 * pair (`commands-layouts.test.ts`).
 */
export const INTENDED_KEY_SHARINGS: readonly IntendedKeySharing[] = [
  {
    commands: [TIMELINE_COMMANDS.zoomIn, TIMELINE_COMMANDS.zoomScanPageIn],
    reason: "`TimelineToolbar`, which zooms the axis, is not there while “Tagebuch” is open",
  },
  {
    commands: [TIMELINE_COMMANDS.zoomOut, TIMELINE_COMMANDS.zoomScanPageOut],
    reason: "`TimelineToolbar`, which zooms the axis, is not there while “Tagebuch” is open",
  },
  {
    commands: [TIMELINE_COMMANDS.closeFileInspector, TIMELINE_COMMANDS.leaveScanPageMagnifier],
    reason: "while the magnifier is on, its command takes Esc first (`hasPriority` of `useEscapeCommand`)",
  },
  {
    commands: [TIMELINE_COMMANDS.closeFileInspector, TIMELINE_COMMANDS.leaveTextField],
    reason: "`leaveTextField` applies only in a text field, where `closeFileInspector` waits (no `inInputs`)",
  },
  {
    commands: [TRANSCRIPTION_COMMANDS.showPreviousTranscriptLine, TRANSCRIPTION_COMMANDS.moveContextUp],
    reason: "each does nothing unless the focus is in its part, the transcript or the list",
  },
  {
    commands: [TRANSCRIPTION_COMMANDS.showNextTranscriptLine, TRANSCRIPTION_COMMANDS.moveContextDown],
    reason: "each does nothing unless the focus is in its part, the transcript or the list",
  },
  {
    commands: [TRANSCRIPTION_COMMANDS.showNextDiaryEntry, TRANSCRIPTION_COMMANDS.showNextPhotoSubject],
    reason: "only one sheet is open at a time, for a diary entry or for a photo",
  },
  {
    commands: [TRANSCRIPTION_COMMANDS.showFollowingDiaryEntry, TRANSCRIPTION_COMMANDS.showNextPhotoSubject],
    reason: "only one sheet is open at a time, for a diary entry or for a photo",
  },
  {
    commands: [TRANSCRIPTION_COMMANDS.showPreviousDiaryEntry, TRANSCRIPTION_COMMANDS.showPreviousPhotoSubject],
    reason: "only one sheet is open at a time, for a diary entry or for a photo",
  },
];
