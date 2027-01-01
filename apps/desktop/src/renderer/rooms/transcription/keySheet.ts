/**
 * How the commands of the room “Transkription” are listed on the sheet “Alle Tasten”: the headings of its parts, whose
 * commands are registered in scopes of their own (`commands.ts`), and that typing works without a click.
 */
import { msg } from "@lingui/core/macro";
import type { RoomKeySheetInput } from "../../commands/index.ts";
import { TRANSCRIPTION_COMMANDS } from "./commands.ts";

/** What the room “Transkription” says about its commands for the sheet “Alle Tasten”. */
export const TRANSCRIPTION_KEY_SHEET: RoomKeySheetInput = {
  sharedKeySheetRows: [
    {
      commands: [TRANSCRIPTION_COMMANDS.openPictureLightbox],
      label: msg({
        comment:
          "Sheet “Alle Tasten”, room “Transkription”, after the key F: it shows the picture of the open sheet large (a photo, a scan of the diary, an image kept as context); not a video, beside which letters are typed into the new line",
        message: "Foto, Scan oder Kontextbild groß ansehen",
      }),
    },
  ],
  sectionInputs: [
    {
      scope: "rooms/transcription/lineEdit",
      heading: msg({
        comment: "Heading on the sheet “Alle Tasten”, room “Transkription”: keys while a transcript line is edited",
        message: "Beim Bearbeiten einer Zeile",
      }),
    },
    {
      scope: "rooms/transcription/photo",
      heading: msg({
        comment: "Heading on the sheet “Alle Tasten”, room “Transkription”: keys while a photo gets its description",
        message: "Beim Beschreiben eines Fotos",
      }),
    },
    {
      scope: "rooms/transcription/textField",
      heading: msg({
        comment:
          "Heading on the sheet “Alle Tasten”, room “Transkription”: keys while the text cursor is in the description of a picture, the text of a diary entry or the title of a context item",
        message: "Beim Beschreiben und Abtippen",
      }),
    },
    {
      scope: "rooms/transcription/list",
      heading: msg({
        comment:
          "Heading on the sheet “Alle Tasten”, room “Transkription”: keys while a context item in the list on the left has the keyboard focus",
        message: "In der Liste, auf einem Kontextstück",
      }),
    },
  ],
  hint: {
    keys: msg({
      comment:
        "Sheet “Alle Tasten”, room “Transkription”, in the column of the keys: no key but simply starting to type",
      message: "Einfach lostippen",
    }),
    label: msg({
      comment:
        "Sheet “Alle Tasten”, room “Transkription”, after “Einfach lostippen”: what is typed outside a field lands in the row for a new transcript line",
      message: "Schreibt in die neue Zeile, auch ohne Klick ins Feld",
    }),
  },
};
