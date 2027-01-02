/**
 * How the commands of the room “Vorschau” are listed on the sheet “Alle Tasten”: in the same four sections, in the same
 * order and with opposite keys in one row, as in the list of keys of the exported HTML file (`formatKeyboardShortcutsHtml`
 * in `packages/media/src/viewer/dialogs-html.ts`). What changes in one belongs in the other, too.
 */
import { msg } from "@lingui/core/macro";
import type { KeySheetRow, RoomKeySheetInput } from "../../commands/index.ts";
import { PREVIEW_COMMANDS, SOLO_TRACK_COMMANDS } from "./commands.ts";

/** “Abspielen und springen”: the keys that play, go to another time and change the speed. */
const PLAYBACK_ROWS: readonly KeySheetRow[] = [
  { commands: [PREVIEW_COMMANDS.togglePlayback] },
  {
    commands: [PREVIEW_COMMANDS.skipBack, PREVIEW_COMMANDS.skipForward],
    label: msg({
      comment: "Sheet “Alle Tasten”, room “Vorschau”, after the keys ← and →: they skip five seconds back or on",
      message: "5 s zurück, vor",
    }),
  },
  {
    commands: [PREVIEW_COMMANDS.skipFarBack, PREVIEW_COMMANDS.skipFarForward],
    label: msg({
      comment: "Sheet “Alle Tasten”, room “Vorschau”, after the keys J and L: they skip 30 seconds back or on",
      message: "30 s zurück, vor",
    }),
  },
  {
    commands: [PREVIEW_COMMANDS.showPreviousLine, PREVIEW_COMMANDS.showNextLine],
    label: msg({
      comment:
        "Sheet “Alle Tasten”, room “Vorschau”, after the keys ↑ and ↓: they go to the previous or next line of the session transcript",
      message: "Zur vorigen, nächsten Zeile",
    }),
  },
  {
    commands: [PREVIEW_COMMANDS.focusPlainTime],
    label: msg({
      comment:
        "Sheet “Alle Tasten”, room “Vorschau”, after the key G: it leads to the field for a time of day, where digits and Enter go there (1305 is 13:05)",
      message: "Zu einer Uhrzeit springen, etwa 1305, dann Enter",
    }),
  },
  {
    commands: [PREVIEW_COMMANDS.showNextEpisode, PREVIEW_COMMANDS.showPreviousEpisode],
    label: msg({
      comment: "Sheet “Alle Tasten”, room “Vorschau”, after the keys N and Shift N",
      message: "Nächste, vorige Episode",
    }),
  },
  {
    commands: [PREVIEW_COMMANDS.slowDown, PREVIEW_COMMANDS.speedUp],
    label: msg({
      comment: "Sheet “Alle Tasten”, room “Vorschau”, after the keys F7 and Shift F7: they change the playback speed",
      message: "Langsamer, schneller",
    }),
  },
];

/** “Ton”: the keys that mute tracks or play only one of them. */
const SOUND_ROWS: readonly KeySheetRow[] = [
  {
    commands: [PREVIEW_COMMANDS.soloTrack, PREVIEW_COMMANDS.muteTrack],
    label: msg({
      comment:
        "Sheet “Alle Tasten”, room “Vorschau”, after the keys S and M: they act on the device track under the mouse pointer; M pressed anywhere else switches the whole sound off and on",
      message:
        "Mit dem Zeiger über einer Gerätespur: nur diese Spur hören, diese Spur stumm. Sonst schaltet M den ganzen Ton.",
    }),
  },
  {
    commands: SOLO_TRACK_COMMANDS,
    isKeySeries: true,
    label: msg({
      comment:
        "Sheet “Alle Tasten”, room “Vorschau”, after the keys 1 … 9: a digit lets only the device track with that number (counted from the top) be heard",
      message: "Nur diese Spur hören, von oben gezählt",
    }),
  },
  {
    commands: [PREVIEW_COMMANDS.hearAllTracks],
    label: msg({
      comment: "Sheet “Alle Tasten”, room “Vorschau”, after the key 0, below the row of the keys 1 … 9",
      message: "Wieder alle Spuren hören",
    }),
  },
];

/** “Ansicht”: the keys for full screen, the scale of the time axis, the column “Kontext” and this sheet. */
const VIEW_ROWS: readonly KeySheetRow[] = [
  { commands: [PREVIEW_COMMANDS.toggleFullscreen] },
  {
    commands: [PREVIEW_COMMANDS.zoomIn, PREVIEW_COMMANDS.zoomOut],
    label: msg({
      comment: "Sheet “Alle Tasten”, room “Vorschau”, after the keys + and −",
      message: "Zeitachse vergrößern, verkleinern",
    }),
  },
  { commands: [PREVIEW_COMMANDS.toggleContext] },
  { commands: [PREVIEW_COMMANDS.hideContext] },
  { commands: [PREVIEW_COMMANDS.showKeySheet] },
];

/** “Text und Suche”: the keys for the session transcript. */
const TEXT_ROWS: readonly KeySheetRow[] = [
  {
    commands: [PREVIEW_COMMANDS.toggleFollowing],
    label: msg({
      comment:
        "Sheet “Alle Tasten”, room “Vorschau”, after the key T: whether the session transcript scrolls along while the montage plays",
      message: "Text läuft mit: an, aus",
    }),
  },
  { commands: [PREVIEW_COMMANDS.focusSearch] },
  { commands: [PREVIEW_COMMANDS.editCurrentLine] },
];

/** What the room “Vorschau” says about its commands for the sheet “Alle Tasten”. */
export const PREVIEW_KEY_SHEET: RoomKeySheetInput = {
  sectionInputs: [
    {
      scope: "rooms/preview",
      heading: msg({
        comment: "Heading on the sheet “Alle Tasten”, room “Vorschau”: keys that play and go to another time",
        message: "Abspielen und springen",
      }),
      keySheetRows: PLAYBACK_ROWS,
    },
    {
      scope: "rooms/preview",
      heading: msg({
        comment: "Heading on the sheet “Alle Tasten”, room “Vorschau”: keys for the sound of the device tracks",
        message: "Ton",
      }),
      keySheetRows: SOUND_ROWS,
    },
    {
      scope: "rooms/preview",
      heading: msg({
        comment: "Heading on the sheet “Alle Tasten”, room “Vorschau”: keys that change what is shown (the view)",
        message: "Ansicht",
      }),
      keySheetRows: VIEW_ROWS,
    },
    {
      scope: "rooms/preview",
      heading: msg({
        comment: "Heading on the sheet “Alle Tasten”, room “Vorschau”: keys for the session transcript and its search",
        message: "Text und Suche",
      }),
      keySheetRows: TEXT_ROWS,
    },
  ],
};
