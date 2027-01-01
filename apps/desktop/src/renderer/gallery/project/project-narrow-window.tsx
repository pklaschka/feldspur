/**
 * States of the gallery for “Projekt und Datensatz” in the smallest window with the app enlarged: its navigation leaves
 * the open part least room there, and nothing may push the page into scrolling sideways.
 */
import { showApp, showInNarrowWindow } from "../acting.tsx";
import { CHANGE_LOG } from "./project-fixture.ts";
import { AT_RISK } from "./project-originals.tsx";
import { RESEARCHERS } from "./researchers.tsx";
import type { GalleryState } from "../galleryState.ts";

/** The parts whose forms, tables, chips and buttons need the most room. */
export const PROJECT_NARROW_WINDOW_STATES: readonly GalleryState[] = [
  {
    id: "project-settings-window-1024x576",
    group: "project",
    title: "“Projekt und Datensatz” in a narrow window: dataset details, the labels above their fields",
    render: showInNarrowWindow(showApp("/project/dataset", { getResearchers: async () => RESEARCHERS })),
  },
  {
    id: "project-log-window-1024x576",
    group: "project",
    title: "“Projekt und Datensatz” in a narrow window: change log, each step as a block",
    render: showInNarrowWindow(showApp("/project/log", { changeLog: async () => CHANGE_LOG })),
  },
  {
    id: "project-originals-window-1024x576",
    group: "project",
    title: "“Projekt und Datensatz” in a narrow window: originals, each folder as a block with its whole path",
    render: showInNarrowWindow(showApp("/project/originals", { getProjectOriginals: async () => AT_RISK })),
  },
  {
    id: "project-researchers-window-1024x576",
    group: "project",
    title: "“Projekt und Datensatz” in a narrow window: researchers, each person as a block",
    render: showInNarrowWindow(showApp("/project/researchers", { getResearchers: async () => RESEARCHERS })),
  },
];
