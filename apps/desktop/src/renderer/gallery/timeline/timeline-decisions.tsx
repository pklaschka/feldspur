/**
 * States of the gallery for the task “Zu entscheiden” of the room “Zeitachse”: the list of decision points, the sidebar
 * of a contradiction in its three states, a group of similar contradictions, and the dialog “Uhrzeit eintragen” opened
 * from a row. Listed by `timeline.tsx` among the room's states; the sessions they show are in
 * `timeline-decisions-fixture.ts`.
 */
import type { SessionView } from "../../../shared/api/index.ts";
import { showAfterSteps, showApp } from "../acting.tsx";
import { SESSION_ID } from "../fixtures/index.ts";
import {
  VIEW_DECIDED,
  VIEW_NOTHING_TO_DECIDE,
  VIEW_STALE,
  VIEW_TO_DECIDE,
  VIEW_WITH_GROUP,
} from "./timeline-decisions-fixture.ts";
import { withPicturesAndPlayableRecordings } from "./timeline-media.tsx";
import type { GalleryState } from "../galleryState.ts";

const TASK = `/session/${SESSION_ID}/timeline/decisions`;

// Selectors without the UI's words, so the steps act alike in German and in English.
/** The sidebar of the decision point shown, for the steps that act in it: the room's only sidebar. */
const INSPECTOR_SELECTOR = "main aside";
/** The task panel showing “Zu entscheiden”, which holds the list of decision points. */
const TASK_PANEL_SELECTOR = 'section[data-task="decisions"]';

/** The states of the task “Zu entscheiden”. */
export const TIMELINE_DECISION_STATES: GalleryState[] = [
  {
    id: "timeline-decisions",
    design: "zeitachse-pruefen",
    group: "rooms/timeline",
    title:
      "Task “Zu entscheiden”: the list of decision points with the contradiction of V-03 open in the sidebar, a reason typed",
    render: withPicturesAndPlayableRecordings(
      showAfterSteps(
        [{ type: "Pixel schreibt das Aufnahmeende in die Metadaten.", into: `${INSPECTOR_SELECTOR} textarea` }],
        showTask("?source=v3", VIEW_TO_DECIDE),
      ),
    ),
  },
  {
    id: "timeline-decisions-time-entry",
    design: "uhrzeit-eintragen",
    group: "rooms/timeline",
    title: "Task “Zu entscheiden”: “Uhrzeit eintragen” for the photo without a time, opened from its row",
    render: withPicturesAndPlayableRecordings(
      showAfterSteps(
        [
          { type: "Pixel schreibt das Aufnahmeende in die Metadaten.", into: `${INSPECTOR_SELECTOR} textarea` },
          { click: `${TASK_PANEL_SELECTOR} li[data-decision-point-id="f14"] button[aria-haspopup="dialog"]` },
          { type: "1105", into: "dialog[open] form input[type=text]" },
        ],
        showTask("?source=v3", VIEW_TO_DECIDE),
      ),
    ),
  },
  {
    id: "timeline-decisions-list",
    group: "rooms/timeline",
    title: "Task “Zu entscheiden”: the list of decision points with none of them open",
    render: withPicturesAndPlayableRecordings(showTask("", VIEW_TO_DECIDE)),
  },
  {
    id: "timeline-decisions-decided-filter",
    group: "rooms/timeline",
    title: "Task “Zu entscheiden”: the filter “Entschieden” with the decision on V-03 open in the sidebar",
    render: withPicturesAndPlayableRecordings(showTask("?filter=decided&source=v3", VIEW_DECIDED)),
  },
  {
    id: "timeline-decisions-stale",
    group: "rooms/timeline",
    title: "Task “Zu entscheiden”: a decision to look at anew, the sidebar says what changed",
    render: withPicturesAndPlayableRecordings(showTask("?source=v3", VIEW_STALE)),
  },
  {
    id: "timeline-decisions-group",
    group: "rooms/timeline",
    title: "Task “Zu entscheiden”: forty videos of one device with the same contradiction as one row, open",
    render: withPicturesAndPlayableRecordings(showTask("?source=g1", VIEW_WITH_GROUP)),
  },
  {
    id: "timeline-decisions-none-of-them",
    group: "rooms/timeline",
    title: "Task “Zu entscheiden”: “Keine der beiden” chosen, the main button leads to “Uhrzeit eintragen”",
    render: withPicturesAndPlayableRecordings(
      showAfterSteps(
        [{ click: `${INSPECTOR_SELECTOR} fieldset label:last-of-type input` }],
        showTask("?source=v3", VIEW_TO_DECIDE),
      ),
    ),
  },
  {
    id: "timeline-decisions-empty",
    group: "rooms/timeline",
    title: "Task “Zu entscheiden” with nothing left to decide",
    render: withPicturesAndPlayableRecordings(showTask("", VIEW_NOTHING_TO_DECIDE)),
  },
  {
    id: "timeline-decisions-help",
    group: "rooms/timeline",
    title: "Task “Zu entscheiden”: “Wie funktioniert das?” open",
    render: withPicturesAndPlayableRecordings(
      showAfterSteps(
        [{ click: `${TASK_PANEL_SELECTOR} button[aria-haspopup="dialog"]` }],
        showTask("", VIEW_TO_DECIDE),
      ),
    ),
  },
];

function showTask(search: string, sessionView: SessionView) {
  return showApp(`${TASK}${search}`, { getSession: async () => sessionView });
}
