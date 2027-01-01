/**
 * States of the gallery for the lines of a recording in the room “Transkription”: the list with the
 * row for a new line as the design shows it, a line being edited, a recording without lines, “Andere Spuren” off,
 * imported lines not read yet, very many lines, a recording whose original is missing, and a line that could not be
 * created; at the end the design's two screens in small windows. The sample data is in
 * `transcription-transcript-fixture.ts`.
 */
import type { ReactNode } from "react";
import { showAfterSteps } from "../acting.tsx";
import { createFailure } from "../errors.tsx";
import { SESSION_ID } from "../fixtures/index.ts";
import { WindowFrame } from "../stage/index.ts";
import { showRoomWithPlayableRecordings } from "./transcription-playback.tsx";
import {
  DESIGN_VIEW,
  EDITED_TRANSCRIPT_LINE_ID,
  MANY_TRANSCRIPT_LINES_VIEW,
  MISSING_ORIGINAL_VIEW,
  UNREAD_IMPORT_VIEW,
} from "./transcription-transcript-fixture.ts";
import type { GalleryState } from "../galleryState.ts";

const ROOM = `/session/${SESSION_ID}/transcription`;
/** V-02 at the point the design shows: 8:22 into the file, 10:41:34. */
const VIDEO_AT_DESIGN_POINT = `${ROOM}?source=v2&at=502000`;

/** The text field of the row for new lines. */
const NEW_TRANSCRIPT_LINE_TEXT_FIELD_SELECTOR = "[data-new-transcript-line-text-field]";

/** The design's screen “text-mitschreiben”: V-02 with a sentence begun in the row for new lines. */
const SHOW_DESIGN_WITH_SENTENCE_BEGUN = showAfterSteps(
  [
    { type: "B1", into: `input:has(~ ${NEW_TRANSCRIPT_LINE_TEXT_FIELD_SELECTOR})` },
    { type: "Die kennt hier jeden beim Vor", into: NEW_TRANSCRIPT_LINE_TEXT_FIELD_SELECTOR },
  ],
  showRoomWithPlayableRecordings(VIDEO_AT_DESIGN_POINT, { getSession: async () => DESIGN_VIEW }),
);

/** The design's screen “text-zeile”: the line of 10:40:25 being edited. */
const SHOW_DESIGN_WITH_LINE_EDITED = showAfterSteps(
  [{ click: `[data-transcript-line-text="${EDITED_TRANSCRIPT_LINE_ID}"]` }],
  showRoomWithPlayableRecordings(VIDEO_AT_DESIGN_POINT, { getSession: async () => DESIGN_VIEW }),
);

/**
 * Sizes of small windows in which the room still has to show every control; the last is the smallest the app allows
 * (1280 × 720) with the app enlarged to 125 %.
 */
const SMALL_WINDOW_SIZES = [
  { width: 1280, height: 800 },
  { width: 1280, height: 720 },
  { width: 1024, height: 576 },
] as const;

/** The design's screen in a small window: list and playback column give way, the text field keeps its room. */
const SMALL_WINDOW_STATES: readonly GalleryState[] = SMALL_WINDOW_SIZES.flatMap(({ width, height }) => {
  const showInSmallWindow = (render: () => ReactNode) => () => (
    <WindowFrame width={width} height={height}>
      {render()}
    </WindowFrame>
  );
  return [
    {
      id: `transcription-transcript-window-${width}x${height}`,
      design: "text-mitschreiben",
      group: "rooms/transcription",
      title: `The lines of V-02 in a window of ${width} × ${height}: narrower columns, every control still there`,
      render: showInSmallWindow(SHOW_DESIGN_WITH_SENTENCE_BEGUN),
    },
    {
      id: `transcription-transcript-line-editing-window-${width}x${height}`,
      design: "text-zeile",
      group: "rooms/transcription",
      title: `A line being edited in a window of ${width} × ${height}: its buttons and the key bar still there`,
      render: showInSmallWindow(SHOW_DESIGN_WITH_LINE_EDITED),
    },
  ];
});

/** The states of this part of the room “Transkription”, in the order of the overview. */
export const TRANSCRIPTION_TRANSCRIPT_STATES: readonly GalleryState[] = [
  {
    id: "transcription-transcript-default",
    design: "text-mitschreiben",
    group: "rooms/transcription",
    title: "Lines of V-02 with a line of A-01 and a photo between them, a sentence begun in the row for new lines",
    render: SHOW_DESIGN_WITH_SENTENCE_BEGUN,
  },
  {
    id: "transcription-transcript-line-editing",
    design: "text-zeile",
    group: "rooms/transcription",
    title: "A line being edited: its fields, “Zeit hierher”, “Hier teilen”, and the key bar of the edited line",
    render: SHOW_DESIGN_WITH_LINE_EDITED,
  },
  {
    id: "transcription-transcript-line-time-correction",
    group: "rooms/transcription",
    title: "“Zeit hierher” on closed lines: one was just corrected, the button of the next one has the focus",
    render: showAfterSteps(
      [
        {
          click: `[data-transcript-line-row="${EDITED_TRANSCRIPT_LINE_ID}"] [data-set-transcript-line-time-to-position]`,
        },
      ],
      showRoomWithPlayableRecordings(VIDEO_AT_DESIGN_POINT, {
        getSession: async () => DESIGN_VIEW,
        updateTranscriptLine: async () => DESIGN_VIEW,
      }),
    ),
  },
  {
    id: "transcription-transcript-empty",
    design: "text-leer",
    group: "rooms/transcription",
    title: "A recording without lines: how transcribing works, and the way to import a transcript",
    render: showRoomWithPlayableRecordings(`${ROOM}?source=v3`, { getSession: async () => DESIGN_VIEW }),
  },
  {
    id: "transcription-transcript-recording-starts",
    group: "rooms/transcription",
    title: "The recorder A-01 with rows where the videos begin that run beside it",
    render: showRoomWithPlayableRecordings(`${ROOM}?source=a1`, { getSession: async () => DESIGN_VIEW }),
  },
  {
    id: "transcription-transcript-jump-origin",
    group: "rooms/transcription",
    title: "V-02 after a jump from the recorder A-01: the way back above the lines, and what runs at the same time",
    render: showAfterSteps(
      [{ click: 'main section header button[data-kind="audio"]' }, { click: "main section li > a[href*='v2']" }],
      showRoomWithPlayableRecordings(VIDEO_AT_DESIGN_POINT, { getSession: async () => DESIGN_VIEW }),
    ),
  },
  {
    id: "transcription-transcript-external-transcript-items-off",
    group: "rooms/transcription",
    title: "“Andere Spuren zeigen” switched off: only the recording's own lines",
    render: showAfterSteps(
      [{ click: 'main section header input[role="switch"]' }],
      showRoomWithPlayableRecordings(VIDEO_AT_DESIGN_POINT, { getSession: async () => DESIGN_VIEW }),
    ),
  },
  {
    id: "transcription-transcript-unread-import",
    group: "rooms/transcription",
    title: "Imported lines not read yet: the stripe at the edge and the bar above the lines",
    render: showRoomWithPlayableRecordings(VIDEO_AT_DESIGN_POINT, { getSession: async () => UNREAD_IMPORT_VIEW }),
  },
  {
    id: "transcription-transcript-many-lines",
    group: "rooms/transcription",
    title: "3000 lines in one recording",
    render: showRoomWithPlayableRecordings(VIDEO_AT_DESIGN_POINT, {
      getSession: async () => MANY_TRANSCRIPT_LINES_VIEW,
    }),
  },
  {
    id: "transcription-transcript-missing-original",
    group: "rooms/transcription",
    title: "A recording whose original is missing: lines can be read and changed, the row for new lines is off",
    render: showAfterSteps(
      [{ click: '[data-transcript-line-text="line-v4-1"]' }],
      showRoomWithPlayableRecordings(`${ROOM}?source=v4`, { getSession: async () => MISSING_ORIGINAL_VIEW }),
    ),
  },
  {
    id: "transcription-transcript-error",
    group: "rooms/transcription",
    title: "A line that could not be created: the reason above the row, the text back in the field",
    render: showAfterSteps(
      [
        { type: "Die kennt hier jeden beim Vornamen.", into: NEW_TRANSCRIPT_LINE_TEXT_FIELD_SELECTOR },
        { click: `${NEW_TRANSCRIPT_LINE_TEXT_FIELD_SELECTOR} ~ button` },
      ],
      showRoomWithPlayableRecordings(VIDEO_AT_DESIGN_POINT, {
        getSession: async () => DESIGN_VIEW,
        addTranscriptLine: () => Promise.reject(createFailure("main/open-project.projectSwitched", "state")),
      }),
    ),
  },
  ...SMALL_WINDOW_STATES,
];
