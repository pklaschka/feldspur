/**
 * Commands of the room “Material”. They are registered here and listed in `shell/commands.ts`; the room attaches what
 * they do while it is open.
 */
import { msg } from "@lingui/core/macro";
import { PLAYBACK_KEYS } from "../../../shared/playback-keys.ts";
import { defineCommands } from "../../commands/index.ts";

/**
 * Collecting (the system's dialog for files, and the one for folders), clearing the selection, the originals
 * (checking all of them again, searching a folder for those that are not at their place), opening the chosen file
 * in the lightbox (F, while files are chosen: it opens for exactly one with a picture or video, and otherwise a message says
 * why nothing opens), and the playback of a video in the lightbox (“Groß ansehen” in its menu), which apply only while
 * one is shown.
 */
export const MATERIAL_COMMANDS = defineCommands("rooms/material", {
  collectFiles: {
    label: msg({
      comment:
        "Command, button and menu entry: opens the system's dialog to choose files that are read into the session",
      message: "Dateien einsammeln…",
    }),
    keys: [],
  },
  collectFolders: {
    label: msg({
      comment:
        "Command, button and menu entry: opens the system's dialog to choose folders whose files are read into the session",
      message: "Ordner einsammeln…",
    }),
    keys: [],
  },
  checkOriginals: {
    label: msg({
      comment:
        "Command and button in the room “Material”: reads every original file of the session again and compares size and checksum with collecting",
      message: "Originale prüfen",
    }),
    keys: [],
  },
  searchOriginals: {
    label: msg({
      comment:
        "Command and button: opens the system's dialog to choose a folder in which Feldspur looks for original files that are missing or changed",
      message: "Originale suchen…",
    }),
    keys: [],
  },
  openFileLightbox: {
    label: msg({
      comment:
        "Command in the room “Material”, menu entry and entry of the sheet “Alle Tasten”: shows the one file chosen in the list large, a photo, scan or video",
      message: "Gewählte Datei groß ansehen",
    }),
    // As a position, as in the other rooms: a bare letter is refused by `defineCommands`.
    keys: ["[KeyF]"],
    ignoresKeyRepeat: true,
  },
  toggleVideoLightboxPlayback: {
    label: msg({
      comment:
        "Command in the room “Material” and entry of the sheet “Alle Tasten”: starts playing the video in the lightbox (“Groß ansehen”), or pauses it",
      message: "Großes Video abspielen, anhalten",
    }),
    keys: PLAYBACK_KEYS.togglePlayback,
    // The command applies in the video lightbox only, where nothing is typed: Space plays there as in every player.
    keysInDialog: ["Space"],
    inInputs: true,
    ignoresKeyRepeat: true,
  },
  skipVideoLightboxBack: {
    label: msg({
      comment:
        "Command in the room “Material” and entry of the sheet “Alle Tasten”: moves the video in the lightbox five seconds back",
      message: "Großes Video 5 s zurück",
    }),
    keys: PLAYBACK_KEYS.skipBack,
    inInputs: true,
  },
  skipVideoLightboxForward: {
    label: msg({
      comment:
        "Command in the room “Material” and entry of the sheet “Alle Tasten”: moves the video in the lightbox five seconds on",
      message: "Großes Video 5 s vor",
    }),
    keys: PLAYBACK_KEYS.skipForward,
    inInputs: true,
  },
  chooseNone: {
    label: msg({
      comment: "Command and link in the bar of chosen files: nothing is chosen afterwards",
      message: "Auswahl aufheben",
    }),
    keys: ["Escape"],
  },
});
