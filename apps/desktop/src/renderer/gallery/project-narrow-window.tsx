/**
 * States of the gallery for “Projekt und Datensatz” in a window as narrow as the app allows: its navigation leaves the
 * open part least room there, and nothing may push the page into scrolling sideways.
 */
import { showApp, showInNarrowWindow } from "./acting.tsx";
import { CHANGE_LOG } from "./project-fixture.ts";
import { AT_RISK } from "./project-originals.tsx";
import { RESEARCHERS } from "./researchers.tsx";
import type { GalleryState } from "./states.tsx";

/** The parts whose forms, chips and buttons need the most room. */
export const PROJECT_NARROW_WINDOW_STATES: readonly GalleryState[] = [
  {
    id: "project-settings-window-900x640",
    group: "project",
    title: "“Projekt und Datensatz” in a narrow window: dataset details, the labels above their fields",
    render: showInNarrowWindow(showApp("/project/dataset", { getResearchers: async () => RESEARCHERS })),
  },
  {
    id: "project-log-window-900x640",
    group: "project",
    title: "“Projekt und Datensatz” in a narrow window: change log, a long session name on two lines of its chip",
    render: showInNarrowWindow(showApp("/project/log", { changeLog: async () => CHANGE_LOG })),
  },
  {
    id: "project-originals-window-900x640",
    group: "project",
    title: "“Projekt und Datensatz” in a narrow window: originals, the buttons of the sheet below its heading",
    render: showInNarrowWindow(showApp("/project/originals", { getProjectOriginals: async () => AT_RISK })),
  },
];
