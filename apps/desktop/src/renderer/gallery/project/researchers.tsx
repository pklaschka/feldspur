/**
 * States of the gallery for the part “Forschende” of “Projekt und Datensatz”: the list, a project without
 * researchers, the row's menu, and the dialog while adding and after the main process rejected an ORCID iD.
 */
import type { ResearcherView } from "../../../shared/api/index.ts";
import { showAfterSteps, showApp } from "../acting.tsx";
import { createFailure } from "../errors.tsx";
import { SESSION_ID } from "../fixtures/index.ts";
import type { GalleryState } from "../galleryState.ts";

const RESEARCHERS_PATH = "/project/researchers";

/**
 * Three researchers: one the dataset names, one with devices in several sessions, one without a device. The first two
 * were present at the session of the fixtures (`SESSION_ID`).
 */
export const RESEARCHERS: ResearcherView[] = [
  {
    id: "p1",
    name: "Testperson A",
    short: "TA",
    orcid: "0000-0002-1825-0097",
    note: "",
    creator: true,
    presentSessionIds: [SESSION_ID],
    devices: [
      { label: "Handy Testperson A", sourceKind: "video", sessions: ["Wochenmarkt Südstadt"] },
      { label: "Tagebuch", sourceKind: "diary", sessions: ["Wochenmarkt Südstadt", "Sommerfest am Alten Hafen"] },
    ],
  },
  {
    id: "p2",
    name: "Testperson B",
    short: "TB",
    orcid: "",
    note: "",
    creator: false,
    presentSessionIds: [SESSION_ID],
    devices: [
      { label: "Audiorekorder ZOOM", sourceKind: "audio", sessions: ["Wochenmarkt Südstadt"] },
      { label: "Kamera Stativ", sourceKind: "video", sessions: ["Wochenmarkt Südstadt"] },
      { label: "Fotos Marktstand", sourceKind: "photo", sessions: ["Wochenmarkt Südstadt"] },
    ],
  },
  {
    id: "p3",
    name: "Testperson C",
    short: "TC",
    orcid: "",
    note: "nur am 10.09. dabei",
    creator: false,
    presentSessionIds: [],
    devices: [],
  },
];

const listed = { getResearchers: async () => RESEARCHERS };
const ADD = "main section header button";
const ROW_MENU = 'main tbody tr:nth-of-type(2) button[aria-haspopup="menu"]';

/** A main process that rejects every ORCID iD, as it does one with a wrong check digit. */
const rejecting = {
  ...listed,
  addResearcher: async () => {
    throw createFailure("main/researchers.orcidInvalid", "input", { given: "0000-0002-1825-0098" });
  },
};

/** The states, in the order in which the work meets them. */
export const RESEARCHER_STATES: readonly GalleryState[] = [
  {
    id: "project-researchers",
    design: "projekt-forschende",
    group: "project",
    title: "“Projekt und Datensatz”: researchers with their devices",
    render: showApp(RESEARCHERS_PATH, listed),
  },
  {
    id: "project-researchers-empty",
    group: "project",
    title: "“Projekt und Datensatz”: nobody entered yet",
    render: showApp(RESEARCHERS_PATH, { getResearchers: async () => [] }),
  },
  {
    id: "project-researchers-menu",
    group: "project",
    title: "“Projekt und Datensatz”: the menu of a researcher",
    render: showAfterSteps([{ click: ROW_MENU }], showApp(RESEARCHERS_PATH, listed)),
  },
  {
    id: "project-researcher-new",
    group: "project",
    title: "“Projekt und Datensatz”: adding a researcher, sent without a name",
    render: showAfterSteps(
      [{ click: ADD }, { click: 'dialog[open] button[type="submit"]' }],
      showApp(RESEARCHERS_PATH, listed),
    ),
  },
  {
    id: "project-researcher-rejected",
    group: "project",
    title: "“Projekt und Datensatz”: the ORCID iD of a new researcher was rejected",
    render: showAfterSteps(
      [
        { click: ADD },
        { type: "Testperson D", into: "dialog[open] form input" },
        { click: 'dialog[open] button[type="submit"]' },
      ],
      showApp(RESEARCHERS_PATH, rejecting),
    ),
  },
];
