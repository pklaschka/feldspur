/**
 * States of the gallery for the details of a file in the room “Material” (`FileDetails`): a recording, a photo without
 * a time, a diary page, and in the smallest window. While the session's day is unknown: `date-awaiting.tsx`.
 */
import { showAfterSteps, showApp, showInNarrowWindow } from "../acting.tsx";
import {
  getFileDetailsSelector,
  getFileEntrySelector,
  getFileMenuSelector,
  MATERIAL_ROOM_PATH as ROOM,
} from "./material-selectors.ts";
import type { GalleryState } from "../states.tsx";
import { VIEW_WITH_ENTERED_TIMES, VIEW_WITH_EVIDENCE } from "../timeline/timeline-inspector.tsx";

/** The details of a file, opened by its short label or its menu. */
export const FILE_DETAILS_STATES: readonly GalleryState[] = [
  {
    id: "material-file-details",
    group: "rooms/material",
    title: "Material: the details of a recording that continues another and whose original is missing",
    render: showAfterSteps([{ click: getFileDetailsSelector("v5") }], showApp(ROOM)),
  },
  {
    id: "material-file-details-untimed",
    group: "rooms/material",
    title: "Material: the details of a photo without a time of day, opened from its menu",
    render: showAfterSteps(
      [{ click: getFileMenuSelector("f14") }, { click: getFileEntrySelector("f14", 3) }],
      showApp(ROOM),
    ),
  },
  {
    id: "material-file-details-page",
    group: "rooms/material",
    title: "Material: the details of a diary page with a further image",
    render: showAfterSteps([{ click: getFileDetailsSelector("t1") }], showApp(ROOM)),
  },
  {
    id: "material-file-details-evidence",
    group: "rooms/material",
    title: "Material: the details of a video with two pieces of time evidence, one of them switched off",
    render: showAfterSteps(
      [{ click: getFileDetailsSelector("v2") }],
      showApp(ROOM, { getSession: async () => VIEW_WITH_EVIDENCE }),
    ),
  },
  {
    id: "material-file-details-entered-times",
    group: "rooms/material",
    title: "Material: the details of a video with two times entered by hand, each with a button that deletes it",
    render: showAfterSteps(
      [{ click: getFileDetailsSelector("v2") }],
      showApp(ROOM, { getSession: async () => VIEW_WITH_ENTERED_TIMES }),
    ),
  },
  {
    id: "material-file-details-window-1024x576",
    group: "rooms/material",
    title: "Material: the details of a recording in the smallest window, the app enlarged; they scroll",
    render: showInNarrowWindow(showAfterSteps([{ click: getFileDetailsSelector("v5") }], showApp(ROOM))),
  },
];
