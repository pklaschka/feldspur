/**
 * States of the gallery for the room “Material” while files are chosen: the bar of chosen files, its menu, a drag
 * (as it starts, and over a device), and the message after the key F when nothing can be shown in the lightbox.
 */
import { showAfterSteps, showApp, showInNarrowWindow } from "../acting.tsx";
import { MATERIAL_ROOM_PATH as ROOM, UNFOLD_SELECTOR } from "../material-selectors.ts";
import type { GalleryState } from "../galleryState.ts";

/** The link that unfolds the photos of the fourth device (the camera). */
const CAMERA_UNFOLD_SELECTOR = 'main section:nth-of-type(4) p button[aria-expanded="false"]';
/** The third device (the phone), as a place to drop files on. */
const PHONE_SELECTOR = "main section:nth-of-type(3)";

/** The list of the room, where the keys of the room are pressed. */
const ROOM_SELECTOR = "main";
/** The key F (“Gewählte Datei groß ansehen”), pressed in the room. */
const OPEN_FILE_LIGHTBOX_KEY_STEP = { pressKey: "f", atKeyPosition: "KeyF", on: ROOM_SELECTOR } as const;

/** The room with three files of two devices chosen. */
const SHOW_THREE_CHOSEN = showAfterSteps(
  [
    { click: getFileCheckboxSelector("v1") },
    { click: getFileCheckboxSelector("v2") },
    { click: getFileCheckboxSelector("f14") },
  ],
  showApp(ROOM),
);

/** Several files chosen, and what the bar offers for them. */
export const CHOSEN_STATES: readonly GalleryState[] = [
  {
    id: "material-chosen",
    design: "material-auswahl",
    group: "rooms/material",
    title: "Material: three files of two devices are chosen",
    render: SHOW_THREE_CHOSEN,
  },
  {
    id: "material-chosen-window-1024x576",
    group: "rooms/material",
    title: "Material: three files are chosen in the smallest window, the app enlarged; the bar stays on one line",
    render: showInNarrowWindow(SHOW_THREE_CHOSEN),
  },
  {
    id: "material-chosen-dragging",
    group: "rooms/material",
    title: "Material: a file that was not chosen is dragged; the bar offers a new device",
    render: showAfterSteps([{ click: getFileCheckboxSelector("v1") }, { dragStart: "main #file-v2" }], showApp(ROOM)),
  },
  {
    id: "material-chosen-dragging-over-device",
    design: "material-auswahl",
    group: "rooms/material",
    title: "Material: three photos are dragged over the phone; devices that hold none of them fold their files",
    render: showAfterSteps(
      [
        { click: CAMERA_UNFOLD_SELECTOR },
        { click: getFileCheckboxSelector("f11") },
        { click: getFileCheckboxSelector("f12") },
        { click: getFileCheckboxSelector("f13") },
        { dragStart: "main #file-f11" },
        { dragOver: PHONE_SELECTOR },
      ],
      showApp(ROOM),
    ),
  },
  {
    id: "material-chosen-lightbox-several",
    group: "rooms/material",
    title:
      "Material: the key F with three files chosen: nothing opens, a message says that “Groß ansehen” takes exactly one file",
    render: showAfterSteps(
      [
        { click: getFileCheckboxSelector("v1") },
        { click: getFileCheckboxSelector("v2") },
        { click: getFileCheckboxSelector("f14") },
        OPEN_FILE_LIGHTBOX_KEY_STEP,
      ],
      showApp(ROOM),
    ),
  },
  {
    id: "material-chosen-lightbox-sound-recording",
    group: "rooms/material",
    title: "Material: the key F with one sound recording chosen: nothing opens, a message says that it has no picture",
    render: showAfterSteps([{ click: getFileCheckboxSelector("a1") }, OPEN_FILE_LIGHTBOX_KEY_STEP], showApp(ROOM)),
  },
  {
    id: "material-chosen-photos",
    group: "rooms/material",
    title: "Material: photos are chosen and can become diary pages; the list of devices is open",
    render: showAfterSteps(
      [
        { click: UNFOLD_SELECTOR },
        { click: 'main section:nth-of-type(4) thead input[type="checkbox"]' },
        { click: 'main section:has(> output) button[aria-haspopup="menu"]' },
      ],
      showApp(ROOM),
    ),
  },
];

/** The box that chooses a file, by the file's id in the fixture. */
function getFileCheckboxSelector(id: string) {
  return `main #file-${id} input[type="checkbox"]`;
}
