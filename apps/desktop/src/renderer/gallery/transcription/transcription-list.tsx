/**
 * States of the gallery for the list on the left of the room “Transkription”: recordings with the state of their
 * lines, diary, context and photos; the same narrowed to recordings without lines, with hits of the search and with a
 * search that finds nothing; and a session without context items. The session is `TRANSCRIPTION_VIEW`
 * (`transcription-fixture.ts`).
 */
import type { SessionView } from "../../../shared/api/index.ts";
import { showAfterSteps } from "../acting.tsx";
import { SESSION_ID } from "../fixtures/index.ts";
import { TRANSCRIPTION_VIEW, TRANSCRIPTION_VIEW_WITHOUT_CONTEXT } from "./transcription-fixture.ts";
import { showRoomWithPlayableRecordings } from "./transcription-playback.tsx";
import type { GalleryState } from "../galleryState.ts";

/** The room with the video V-02 open, as the design shows it. */
const ROOM_WITH_RECORDING = `/session/${SESSION_ID}/transcription?source=v2`;

/** The switch “2 noch ohne Zeilen” in the heading of “Aufnahmen”: the one toggle button of the list. */
const WITHOUT_TRANSCRIPT_LINES_SWITCH_SELECTOR = "main nav button[aria-pressed]";

/** The search field above the list. */
const SEARCH_FIELD_SELECTOR = 'main nav input[type="search"]';

/** The choice “Reihenfolge” below the heading of “Aufnahmen”: the one select of the list. */
const RECORDING_LIST_ORDER_SELECT_SELECTOR = "main nav select";

/** The value of “nach Kürzel” in that choice (`RECORDING_LIST_ORDERS` of the room). */
const RECORDING_LIST_ORDER_BY_LABEL = "byLabel";

/** The states of the list, in the order of the overview. */
export const TRANSCRIPTION_LIST_STATES: readonly GalleryState[] = [
  {
    id: "transcription-list-default",
    design: "text-mitschreiben",
    group: "rooms/transcription",
    title: "List on the left: recordings with their state, diary, context with grips, photos; V-02 open",
    render: showRoom(),
  },
  {
    id: "transcription-list-filtered",
    group: "rooms/transcription",
    title: "List narrowed to recordings without lines: the switch reads “Alle zeigen”, the open recording stays",
    render: showAfterSteps([{ click: WITHOUT_TRANSCRIPT_LINES_SWITCH_SELECTOR }], showRoom()),
  },
  {
    id: "transcription-list-by-label",
    group: "rooms/transcription",
    title: "List with the recordings in the order of their labels (“Reihenfolge: nach Kürzel”) instead of by time",
    render: showAfterSteps(
      [{ type: RECORDING_LIST_ORDER_BY_LABEL, into: RECORDING_LIST_ORDER_SELECT_SELECTOR }],
      showRoom(),
    ),
  },
  {
    id: "transcription-list-search",
    group: "rooms/transcription",
    title: "Search in the list: hits in lines and entries with the found words marked",
    render: showAfterSteps([{ type: "Zufahrt frei", into: SEARCH_FIELD_SELECTOR }], showRoom()),
  },
  {
    id: "transcription-list-search-empty",
    group: "rooms/transcription",
    title: "Search in the list that finds nothing",
    render: showAfterSteps([{ type: "Riesenrad", into: SEARCH_FIELD_SELECTOR }], showRoom()),
  },
  {
    id: "transcription-list-no-context",
    group: "rooms/transcription",
    title: "List of a session without context items: the hint and the link to write one",
    render: showRoom(TRANSCRIPTION_VIEW_WITHOUT_CONTEXT),
  },
];

function showRoom(sessionView: SessionView = TRANSCRIPTION_VIEW) {
  return showRoomWithPlayableRecordings(ROOM_WITH_RECORDING, { getSession: async () => sessionView });
}
