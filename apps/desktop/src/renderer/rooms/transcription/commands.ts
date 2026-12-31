/**
 * Commands of the room “Transkription”. They are registered here and listed in `shell/commands.ts`; the room's parts
 * attach what they do while they are open (`useCommand`, for Esc `useEscapeCommand`).
 *
 * Five scopes: a part that does not always apply (the line being edited, a photo, a text field of a sheet, the list)
 * has one of its own and with it a heading on the sheet “Alle Tasten”, and one scope allows a key once. Alt + arrow
 * steps through the lines and, on a context item of the list, moves it: the two handlers each look where the focus is
 * and do nothing when it is not in their part. Mod + Enter steps through diary entries on one sheet and through photos
 * on another, and only one sheet is open at a time.
 *
 * Page Down only leafs on (`showFollowingDiaryEntry`): unlike Mod + Enter it does not confirm “Nur Scan”, does not
 * lead back to the first entry without a text and does not finish. Back, both keys do the same.
 *
 * All commands of transcribing also apply in text fields (`inInputs`): while transcribing, the focus is in the text
 * field nearly all the time. None of them sits on a bare letter; “Groß ansehen” (F) does, and so applies outside text
 * fields only and only on the sheets with a picture, where nothing is typed without a field. “Einfach lostippen” (a
 * printable character without the focus in a field goes to the row at the bottom) is a listener of the room, not a
 * command.
 */
import { msg } from "@lingui/core/macro";
import { PLAYBACK_KEYS } from "../../../shared/playback-keys.ts";
import { defineCommands } from "../../commands/index.ts";

const ROOM_COMMANDS = defineCommands("rooms/transcription", {
  togglePlayback: {
    label: msg({
      comment:
        "Command in the room “Transkription” and line of the key bar below the transcript: starts playing the open recording, or pauses it",
      message: "Abspielen, Anhalten",
    }),
    keys: PLAYBACK_KEYS.togglePlayback,
    // In the video in the lightbox nothing is typed, so Space plays there as in every player.
    keysInDialog: ["Space"],
    inInputs: true,
    ignoresKeyRepeat: true,
  },
  skipBack: {
    label: msg({
      comment: "Command in the room “Transkription”: moves the playback of the open recording five seconds back",
      message: "5 s zurück",
    }),
    keys: PLAYBACK_KEYS.skipBack,
    inInputs: true,
  },
  skipForward: {
    label: msg({
      comment: "Command in the room “Transkription”: moves the playback of the open recording five seconds on",
      message: "5 s vor",
    }),
    keys: PLAYBACK_KEYS.skipForward,
    inInputs: true,
  },
  slowDown: {
    label: msg({
      comment: "Command in the room “Transkription”: plays the open recording one step slower (down to 0.5×)",
      message: "Langsamer",
    }),
    keys: ["F7"],
    inInputs: true,
  },
  speedUp: {
    label: msg({
      comment: "Command in the room “Transkription”: plays the open recording one step faster (up to 2×)",
      message: "Schneller",
    }),
    keys: ["Shift+F7"],
    inInputs: true,
  },
  showPreviousTranscriptLine: {
    label: msg({
      comment:
        "Command in the room “Transkription”: takes the transcript line before the one being edited up for editing",
      message: "Vorige Zeile",
    }),
    keys: ["Alt+ArrowUp"],
    inInputs: true,
  },
  showNextTranscriptLine: {
    label: msg({
      comment:
        "Command in the room “Transkription”: takes the transcript line after the one being edited up for editing; after the last one the focus goes back to the row for new lines",
      message: "Nächste Zeile",
    }),
    keys: ["Alt+ArrowDown"],
    inInputs: true,
  },
  showNextDiaryEntry: {
    label: msg({
      comment:
        "Command and main button of the diary transcription sheet in the room “Transkription”: stores the text and goes on to the next diary entry",
      message: "Nächster Eintrag",
    }),
    keys: ["Mod+Enter"],
    inInputs: true,
    // Held down, the key would run through entry after entry.
    ignoresKeyRepeat: true,
  },
  showFollowingDiaryEntry: {
    label: msg({
      comment:
        "Command in the room “Transkription”, on the key Page Down: stores the text and leafs to the diary entry after this one, without counting an untouched entry as typed up",
      message: "Zum nächsten Eintrag blättern",
    }),
    keys: ["PageDown"],
    inInputs: true,
    ignoresKeyRepeat: true,
  },
  showPreviousDiaryEntry: {
    label: msg({
      comment:
        "Command and button of the diary transcription sheet in the room “Transkription”: stores the text and goes back to the diary entry before",
      message: "Voriger Eintrag",
    }),
    keys: ["Mod+Shift+Enter", "PageUp"],
    inInputs: true,
    ignoresKeyRepeat: true,
  },
  focusSearch: {
    label: msg({
      comment:
        "Command in the room “Transkription”: moves the keyboard focus to the search field above the list on the left; also the field's placeholder and name",
      message: "Im Transkript suchen",
    }),
    keys: ["Mod+F"],
    inInputs: true,
  },
  openPictureLightbox: {
    label: msg({
      comment:
        "Command and button on the picture of a sheet in the room “Transkription” (a photo, a scan of the diary, an image kept as context): shows it large",
      message: "Groß ansehen",
    }),
    // As a position: a bare letter is refused by `defineCommands`. Only where a picture is open; beside a recording
    // the letter is typed into the new line (“Einfach lostippen”), so the video has no key for this.
    keys: ["[KeyF]"],
    ignoresKeyRepeat: true,
  },
  importRecordingTranscript: {
    label: msg({
      comment:
        "Command and button in the room “Transkription”: opens the dialog that takes a finished transcript file (SRT, VTT, JSON, TSV) over as lines of the open recording",
      message: "Transkript importieren…",
    }),
    keys: [],
  },
  addNote: {
    label: msg({
      comment:
        "Command in the room “Transkription”: opens a new work note on the open recording and puts the focus into its text field",
      message: "Notiz zur Datei anlegen",
    }),
    keys: [],
  },
});

const TRANSCRIPT_LINE_EDIT_COMMANDS = defineCommands("rooms/transcription/lineEdit", {
  finishTranscriptLineEdit: {
    label: msg({
      comment:
        "Command in the room “Transkription”, shown in the key bar as “[Esc] fertig”: stores the transcript line being edited and puts the focus back into the row for new lines",
      message: "Zeile fertig",
    }),
    keys: ["Escape"],
    inInputs: true,
  },
  setTranscriptLineTimeToPosition: {
    label: msg({
      comment:
        "Command and button on the transcript line being edited: sets the line's time mark to the point of the recording heard right now",
      message: "Zeit hierher",
    }),
    keys: [],
  },
  splitTranscriptLine: {
    label: msg({
      comment: "Command and button on the transcript line being edited: splits the line in two at the text cursor",
      message: "Hier teilen",
    }),
    keys: ["Shift+Enter"],
    inInputs: true,
  },
});

const PHOTO_COMMANDS = defineCommands("rooms/transcription/photo", {
  showNextPhotoSubject: {
    label: msg({
      comment:
        "Command and main button of the photo subject sheet in the room “Transkription”: stores the description and goes on to the next photo subject; a subject (= “Motiv”) is a single photo or a stack of photos that show the same",
      message: "Nächstes Motiv",
    }),
    keys: ["Mod+Enter", "PageDown"],
    inInputs: true,
    ignoresKeyRepeat: true,
  },
  showPreviousPhotoSubject: {
    label: msg({
      comment:
        "Command and button of the photo subject sheet in the room “Transkription”: stores the description and goes back to the photo subject before; a subject (= “Motiv”) is a single photo or a stack of photos that show the same",
      message: "Voriges Motiv",
    }),
    keys: ["Mod+Shift+Enter", "PageUp"],
    inInputs: true,
    ignoresKeyRepeat: true,
  },
});

const TEXT_FIELD_COMMANDS = defineCommands("rooms/transcription/textField", {
  leaveTextField: {
    label: msg({
      comment:
        "Command in the room “Transkription”, on the key Esc: the text cursor leaves the field for the description of a picture, the text of a diary entry or the title of a context item; what was typed stays and is saved, and the letter keys work again",
      message: "Textfeld verlassen, der Text bleibt",
    }),
    keys: ["Escape"],
    inInputs: true,
  },
});

const LIST_COMMANDS = defineCommands("rooms/transcription/list", {
  moveContextUp: {
    label: msg({
      comment:
        "Command in the list on the left of the room “Transkription”: moves the context item that has the keyboard focus one place up in the order K 1, K 2 …",
      message: "Kontext nach oben",
    }),
    keys: ["Alt+ArrowUp"],
  },
  moveContextDown: {
    label: msg({
      comment:
        "Command in the list on the left of the room “Transkription”: moves the context item that has the keyboard focus one place down in the order K 1, K 2 …",
      message: "Kontext nach unten",
    }),
    keys: ["Alt+ArrowDown"],
  },
});

/**
 * All commands of the room: playing and skipping (F4, F8 and F3, F9 and F5, F7), stepping through lines (Alt + arrow),
 * the diary transcription sheet (Mod + Enter, Page Up and Page Down), the search (Mod + F), import and note; for the
 * line being edited “fertig” (Esc), “Hier teilen” (Shift + Enter) and, without a key, “Zeit hierher”; for a context
 * item of the list moving it (Alt + arrow). On the photo subject sheet the keys of the diary transcription sheet lead
 * from photo to photo. Esc leaves a text field of a sheet and keeps its text. Why they are registered in five scopes:
 * see the head of the file.
 */
export const TRANSCRIPTION_COMMANDS = {
  ...ROOM_COMMANDS,
  ...TRANSCRIPT_LINE_EDIT_COMMANDS,
  ...PHOTO_COMMANDS,
  ...TEXT_FIELD_COMMANDS,
  ...LIST_COMMANDS,
};
