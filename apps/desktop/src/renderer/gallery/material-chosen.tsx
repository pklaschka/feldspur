/**
 * States of the gallery for the room “Material” while files are chosen: the bar of chosen files, its menu, and a drag.
 */
import { showAfterSteps, showApp } from "./acting.tsx";
import { MATERIAL_ROOM_PATH as ROOM, UNFOLD_SELECTOR } from "./material-selectors.ts";
import type { GalleryState } from "./states.tsx";

/** Several files chosen, and what the bar offers for them. */
export const CHOSEN_STATES: readonly GalleryState[] = [
  {
    id: "material-chosen",
    design: "material-auswahl",
    group: "rooms/material",
    title: "Material: three files of two devices are chosen",
    render: showAfterSteps(
      [
        { click: getFileCheckboxSelector("v1") },
        { click: getFileCheckboxSelector("v2") },
        { click: getFileCheckboxSelector("f14") },
      ],
      showApp(ROOM),
    ),
  },
  {
    id: "material-chosen-dragging",
    group: "rooms/material",
    title: "Material: a file that was not chosen is dragged; the bar offers a new device",
    render: showAfterSteps([{ click: getFileCheckboxSelector("v1") }, { dragStart: "main #file-v2" }], showApp(ROOM)),
  },
  {
    id: "material-chosen-photos",
    group: "rooms/material",
    title: "Material: photos are chosen and can become diary pages; the list of devices is open",
    render: showAfterSteps(
      [
        { click: UNFOLD_SELECTOR },
        { click: 'main section:nth-of-type(4) thead input[type="checkbox"]' },
        { click: 'main section[aria-label] button[aria-haspopup="menu"]' },
      ],
      showApp(ROOM),
    ),
  },
];

/** The box that chooses a file, by the file's id in the fixture. */
function getFileCheckboxSelector(id: string) {
  return `main #file-${id} input[type="checkbox"]`;
}
