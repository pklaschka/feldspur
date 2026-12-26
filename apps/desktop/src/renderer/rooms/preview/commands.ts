/**
 * Commands of the room “Vorschau”. They are registered here and listed in `shell/commands.ts`; the room attaches what
 * they do while it is open (`usePreviewViewerCommands.ts`). Nearly all of them only ask the embedded viewer to do
 * something (`runAction`): the keys are bound in the app's registry, not in the frame, so the sheet “Alle Tasten”, the
 * layout test and the key itself cannot disagree.
 *
 * What switches something on and off runs once per press (`ignoresKeyRepeat`), or a held key would let it flicker.
 *
 * Bare letters and digits are bound as positions (`[KeyE]`), arrows and function keys are the same on every layout.
 * The signs `+`, `-` and `?` are bound as characters, wherever the layout types them: as positions they would sit on
 * `´` and `ß` of a German keyboard. On AZERTY the key that types `-` is the digit key 6, and its position wins
 * (“Nur Spur 6 hören”); zooming out is left to the number pad there.
 *
 * `G`, `J`, `L` and `?` do here what they do in the exported HTML file (`ACTION_OF_KEY` in
 * `packages/media/src/viewer/runtime.ts`), so the keys learnt in one hold in the other.
 */
import { msg } from "@lingui/core/macro";
import { defineCommands, type Command } from "../../commands/index.ts";
import type { EmbeddedViewerActionName } from "./embeddedViewer/messages.ts";

/**
 * The commands of the room: playing and moving through the montage, the session transcript and the time line of the
 * embedded viewer, the device tracks (solo, mute), the column “Kontext”, and the pencil at the current line.
 *
 * The digits also apply with Shift, for keyboards that type them that way (AZERTY); see `bindKeys`.
 */
export const PREVIEW_COMMANDS = defineCommands("rooms/preview", {
  // lingui-set comment="Command in the room “Vorschau” (preview), on the sheet “Alle Tasten” and in the tooltip of its button in the embedded viewer"
  togglePlayback: { label: msg`Abspielen oder anhalten`, keys: ["Space"], ignoresKeyRepeat: true },
  showPreviousLine: { label: msg`Zur vorigen Zeile`, keys: ["ArrowUp"] },
  showNextLine: { label: msg`Zur nächsten Zeile`, keys: ["ArrowDown"] },
  skipBack: { label: msg`5 Sekunden zurück`, keys: ["ArrowLeft", "F8"] },
  skipForward: { label: msg`5 Sekunden vor`, keys: ["ArrowRight", "F9"] },
  skipFarBack: { label: msg`30 Sekunden zurück`, keys: ["[KeyJ]"] },
  skipFarForward: { label: msg`30 Sekunden vor`, keys: ["[KeyL]"] },
  slowDown: { label: msg`Langsamer`, keys: ["F7"] },
  speedUp: { label: msg`Schneller`, keys: ["Shift+F7"] },
  focusPlainTime: { label: msg`Zu einer Uhrzeit springen`, keys: ["[KeyG]"] },
  editCurrentLine: { label: msg`Aktuelle Zeile bearbeiten`, keys: ["[KeyE]"], ignoresKeyRepeat: true },
  soloTrack: { label: msg`Solo: nur diese Spur hören`, keys: ["[KeyS]"], ignoresKeyRepeat: true },
  muteTrack: { label: msg`Stumm: diese Spur nicht hören`, keys: ["[KeyM]"], ignoresKeyRepeat: true },
  toggleFollowing: { label: msg`Läuft mit: an, aus`, keys: ["[KeyT]"], ignoresKeyRepeat: true },
  toggleContext: { label: msg`Kontext ein- oder ausblenden`, keys: ["[KeyC]"], ignoresKeyRepeat: true },
  hideContext: { label: msg`Kontext ausblenden`, keys: ["Escape"] },
  showPreviousEpisode: { label: msg`Vorige Episode`, keys: ["Shift+[KeyN]"] },
  showNextEpisode: { label: msg`Nächste Episode`, keys: ["[KeyN]"] },
  zoomIn: { label: msg`Zeitachse vergrößern`, keys: ["+"], unshownKeys: ["="] },
  zoomOut: { label: msg`Zeitachse verkleinern`, keys: ["-"] },
  focusSearch: { label: msg`Im Einsatztranskript suchen`, keys: ["Mod+F"], inInputs: true },
  toggleFullscreen: { label: msg`Vollbild an, aus`, keys: ["[KeyF]"], ignoresKeyRepeat: true },
  switchMontageMode: { label: msg`Zwischenzeiten überspringen`, keys: [] },
  hearAllTracks: {
    label: msg`Alle Spuren hören`,
    keys: ["[Digit0]"],
    unshownKeys: ["Shift+[Digit0]"],
    isOneOfKeySeries: true,
  },
  // lingui-reset
  // lingui-set comment="Command in the room “Vorschau” (preview): only the device track with this number (counted from the top of the time line) is heard"
  soloTrack1: {
    label: msg`Nur Spur 1 hören`,
    keys: ["[Digit1]"],
    unshownKeys: ["Shift+[Digit1]"],
    ignoresKeyRepeat: true,
    isOneOfKeySeries: true,
  },
  soloTrack2: {
    label: msg`Nur Spur 2 hören`,
    keys: ["[Digit2]"],
    unshownKeys: ["Shift+[Digit2]"],
    ignoresKeyRepeat: true,
    isOneOfKeySeries: true,
  },
  soloTrack3: {
    label: msg`Nur Spur 3 hören`,
    keys: ["[Digit3]"],
    unshownKeys: ["Shift+[Digit3]"],
    ignoresKeyRepeat: true,
    isOneOfKeySeries: true,
  },
  soloTrack4: {
    label: msg`Nur Spur 4 hören`,
    keys: ["[Digit4]"],
    unshownKeys: ["Shift+[Digit4]"],
    ignoresKeyRepeat: true,
    isOneOfKeySeries: true,
  },
  soloTrack5: {
    label: msg`Nur Spur 5 hören`,
    keys: ["[Digit5]"],
    unshownKeys: ["Shift+[Digit5]"],
    ignoresKeyRepeat: true,
    isOneOfKeySeries: true,
  },
  soloTrack6: {
    label: msg`Nur Spur 6 hören`,
    keys: ["[Digit6]"],
    unshownKeys: ["Shift+[Digit6]"],
    ignoresKeyRepeat: true,
    isOneOfKeySeries: true,
  },
  soloTrack7: {
    label: msg`Nur Spur 7 hören`,
    keys: ["[Digit7]"],
    unshownKeys: ["Shift+[Digit7]"],
    ignoresKeyRepeat: true,
    isOneOfKeySeries: true,
  },
  soloTrack8: {
    label: msg`Nur Spur 8 hören`,
    keys: ["[Digit8]"],
    unshownKeys: ["Shift+[Digit8]"],
    ignoresKeyRepeat: true,
    isOneOfKeySeries: true,
  },
  soloTrack9: {
    label: msg`Nur Spur 9 hören`,
    keys: ["[Digit9]"],
    unshownKeys: ["Shift+[Digit9]"],
    ignoresKeyRepeat: true,
    isOneOfKeySeries: true,
  },
  // lingui-reset
  showKeySheet: {
    label: msg({
      comment:
        "Command in the room “Vorschau” (preview) on the key “?”: opens the sheet that lists all keyboard shortcuts, as F1 does everywhere",
      message: "Alle Tasten",
    }),
    keys: ["?"],
    ignoresKeyRepeat: true,
  },
});

/**
 * The commands that only ask the embedded viewer to do something, each with the action it sends (`runAction`). The
 * commands missing here do more than that or something else: `hideContext` and `switchMontageMode` change the room's
 * state, `showKeySheet` opens a sheet of the app, the digits name a track (`SOLO_TRACK_COMMANDS`).
 */
export const VIEWER_ACTION_BY_COMMAND = [
  [PREVIEW_COMMANDS.togglePlayback, "togglePlayback"],
  [PREVIEW_COMMANDS.showPreviousLine, "showPreviousLine"],
  [PREVIEW_COMMANDS.showNextLine, "showNextLine"],
  [PREVIEW_COMMANDS.skipBack, "skipBack"],
  [PREVIEW_COMMANDS.skipForward, "skipForward"],
  [PREVIEW_COMMANDS.skipFarBack, "skipFarBack"],
  [PREVIEW_COMMANDS.skipFarForward, "skipFarForward"],
  [PREVIEW_COMMANDS.slowDown, "slowDown"],
  [PREVIEW_COMMANDS.speedUp, "speedUp"],
  [PREVIEW_COMMANDS.focusPlainTime, "focusPlainTime"],
  [PREVIEW_COMMANDS.editCurrentLine, "editCurrentLine"],
  [PREVIEW_COMMANDS.soloTrack, "soloTrack"],
  [PREVIEW_COMMANDS.muteTrack, "muteTrack"],
  [PREVIEW_COMMANDS.toggleFollowing, "toggleFollowing"],
  [PREVIEW_COMMANDS.toggleContext, "toggleContext"],
  [PREVIEW_COMMANDS.showPreviousEpisode, "showPreviousEpisode"],
  [PREVIEW_COMMANDS.showNextEpisode, "showNextEpisode"],
  [PREVIEW_COMMANDS.zoomIn, "zoomIn"],
  [PREVIEW_COMMANDS.zoomOut, "zoomOut"],
  [PREVIEW_COMMANDS.focusSearch, "focusSearch"],
  [PREVIEW_COMMANDS.toggleFullscreen, "toggleFullscreen"],
  [PREVIEW_COMMANDS.hearAllTracks, "hearAllTracks"],
] as const satisfies readonly (readonly [Command, EmbeddedViewerActionName])[];

/**
 * The commands on the digits 1 to 9 in the order of the device tracks: the command at index `deviceTrackIndex` lets
 * only that track be heard.
 */
export const SOLO_TRACK_COMMANDS: readonly Command[] = [
  PREVIEW_COMMANDS.soloTrack1,
  PREVIEW_COMMANDS.soloTrack2,
  PREVIEW_COMMANDS.soloTrack3,
  PREVIEW_COMMANDS.soloTrack4,
  PREVIEW_COMMANDS.soloTrack5,
  PREVIEW_COMMANDS.soloTrack6,
  PREVIEW_COMMANDS.soloTrack7,
  PREVIEW_COMMANDS.soloTrack8,
  PREVIEW_COMMANDS.soloTrack9,
];
