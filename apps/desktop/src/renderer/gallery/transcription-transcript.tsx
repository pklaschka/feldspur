/**
 * States of the gallery for the lines of a recording in the room “Transkription” (package C of Stufe 6): the list with
 * the row for a new line as the design shows it, a line being edited, a recording without lines, “Andere Spuren” off,
 * imported lines not read yet, very many lines, a recording whose original is missing, and a line that could not be
 * created. The session is `TRANSCRIPTION_VIEW` with the lines of V-02 written out as in the design.
 */
import type { SessionView, SourceView, TranscriptView } from "../../shared/api.ts";
import { showAfterSteps, showApp } from "./acting.tsx";
import { createFailure } from "./errors.tsx";
import { SESSION_ID } from "./fixtures.ts";
import { getSessionPlainDateTimeMs } from "./material-fixture.ts";
import type { GalleryState } from "./states.tsx";
import { TRANSCRIPTION_VIEW } from "./transcription-fixture.ts";

const getSource = (sourceId: string) => TRANSCRIPTION_VIEW.sources.find((source) => source.id === sourceId)!;
const VIDEO = getSource("v2");
const RECORDER = getSource("a1");

/** A line of a recording at a time of day. */
function createLineAt(
  source: SourceView,
  lineId: string,
  plainDateTimeMs: number,
  speaker: string,
  text: string,
): TranscriptView {
  const atMediaMs = plainDateTimeMs - source.startPlainDateTimeMs!;
  return { id: lineId, sourceId: source.id, atMediaMs, plainDateTimeMs, speaker, text, isUnreadImport: false };
}

/** The last lines of V-02 as the design shows them: time of day, who speaks, what is said. */
const DESIGN_LINES: readonly (readonly [hour: number, minute: number, second: number, speaker: string, text: string])[] =
  [
    [10, 37, 58, "B1", "Kommen Sie ruhig näher, das Gerät stört mich nicht."],
    [10, 38, 20, "I", "Und wie lange stehen Sie schon an diesem Platz?"],
    [10, 38, 31, "B1", "Seit vierzehn Jahren. Erst mit meinem Vater, dann allein."],
    [10, 38, 55, "B1", "Der Platz hier vorn war immer unserer. Bis zum Frühjahr."],
    [10, 39, 20, "I", "Was ist im Frühjahr passiert?"],
    [10, 39, 48, "B1", "Und dann hat sie gesagt, der Stand muss drei Meter weiter nach links."],
    [10, 40, 2, "B2", "Drei Meter. Wegen der Feuerwehrzufahrt, ja."],
    [10, 40, 25, "B1", "Das war letztes Jahr noch kein Thema. Da standen wir immer bis an die Ecke."],
    [10, 40, 51, "I", "Wer entscheidet das denn?"],
    [10, 41, 3, "B1", "Die Marktaufsicht. Also offiziell das Ordnungsamt, aber hier kommt immer dieselbe Frau."],
    [10, 41, 30, "B2", "Die ist eigentlich ganz in Ordnung."],
  ];

/** How many lines V-02 has in the design; those before the ones it shows are made up evenly. */
const VIDEO_LINE_COUNT = 38;

const EARLIER_VIDEO_LINES = Array.from({ length: VIDEO_LINE_COUNT - DESIGN_LINES.length }, (_, lineIndex) =>
  createLineAt(
    VIDEO,
    `line-v2-earlier-${lineIndex}`,
    getSessionPlainDateTimeMs(10, 33, 20) + lineIndex * 10_000,
    lineIndex % 3 === 0 ? "I" : "B1",
    lineIndex % 3 === 0 ? "Und wie war das früher?" : "Früher standen wir drüben am Brunnen, das war besser.",
  ),
);

const VIDEO_LINES = [
  ...EARLIER_VIDEO_LINES,
  ...DESIGN_LINES.map(([hour, minute, second, speaker, text], lineIndex) =>
    createLineAt(VIDEO, `line-v2-design-${lineIndex}`, getSessionPlainDateTimeMs(hour, minute, second), speaker, text),
  ),
];

/** The line the design shows being edited (“Zeile 10:40:25 in Arbeit”). */
const EDITED_LINE_ID = "line-v2-design-7";

/** The one line of the recorder A-01 that falls into what the design shows of V-02. */
const RECORDER_LINE_DURING_VIDEO = createLineAt(
  RECORDER,
  "line-a1-during-v2",
  getSessionPlainDateTimeMs(10, 40, 11),
  "",
  "Im Rekorder schon mitgeschrieben: Drei Meter. Wegen der Feuerwehrzufahrt, ja.",
);

/** The other 359 lines of A-01, after V-02 has ended, so the list on the left counts 360 as in the design. */
const LATER_RECORDER_LINES = Array.from({ length: 359 }, (_, lineIndex) =>
  createLineAt(
    RECORDER,
    `line-a1-later-${lineIndex}`,
    getSessionPlainDateTimeMs(10, 53) + lineIndex * 15_000,
    "TB",
    "Die Kisten kommen morgens um sechs, da ist hier noch keiner.",
  ),
);

/** The photos taken during V-02 that the design does not show there: moved behind its end. */
const PHOTO_IDS_AFTER_VIDEO = new Set(["f11", "f12", "f13", "f15", "f16", "f17"]);

/** The session with the given lines for V-02; everything else as the design shows it. */
function createViewWithVideoLines(videoLines: readonly TranscriptView[]): SessionView {
  return {
    ...TRANSCRIPTION_VIEW,
    sources: TRANSCRIPTION_VIEW.sources.map((source) => {
      if (source.id === "f10") return { ...source, startPlainDateTimeMs: getSessionPlainDateTimeMs(10, 41, 0) };
      if (PHOTO_IDS_AFTER_VIDEO.has(source.id))
        return { ...source, startPlainDateTimeMs: source.startPlainDateTimeMs! + 15 * 60_000 };
      return source;
    }),
    transcript: [
      ...TRANSCRIPTION_VIEW.transcript.filter((line) => line.sourceId !== VIDEO.id && line.sourceId !== RECORDER.id),
      RECORDER_LINE_DURING_VIDEO,
      ...LATER_RECORDER_LINES,
      ...videoLines,
    ],
  };
}

const DESIGN_VIEW = createViewWithVideoLines(VIDEO_LINES);

/** As after an import: the lines of V-02, every second one imported and not read yet. */
const UNREAD_IMPORT_VIEW = createViewWithVideoLines(
  VIDEO_LINES.map((line, lineIndex) => (lineIndex % 2 === 1 ? { ...line, speaker: "", isUnreadImport: true } : line)),
);

/** 3000 lines over the 19 minutes of V-02, as a long import brings them: the case the list is measured with. */
const MANY_LINES_VIEW = createViewWithVideoLines(
  Array.from({ length: 3000 }, (_, lineIndex) =>
    createLineAt(
      VIDEO,
      `line-v2-many-${lineIndex}`,
      VIDEO.startPlainDateTimeMs! + 1000 + lineIndex * 380,
      ["B1", "I", "B2"][lineIndex % 3]!,
      DESIGN_LINES[lineIndex % DESIGN_LINES.length]![4],
    ),
  ),
);

/** V-04, whose original is missing, with a few lines written before it went. */
const MISSING_ORIGINAL = getSource("v4");
const MISSING_ORIGINAL_VIEW: SessionView = {
  ...DESIGN_VIEW,
  transcript: [
    ...DESIGN_VIEW.transcript,
    ...DESIGN_LINES.slice(0, 4).map(([, , , speaker, text], lineIndex) =>
      createLineAt(
        MISSING_ORIGINAL,
        `line-v4-${lineIndex}`,
        MISSING_ORIGINAL.startPlainDateTimeMs! + 20_000 * (lineIndex + 1),
        speaker,
        text,
      ),
    ),
  ],
};

const ROOM = `/session/${SESSION_ID}/transcription`;
/** V-02 at the point the design shows: 8:22 into the file, 10:41:34. */
const VIDEO_AT_DESIGN_POINT = `${ROOM}?source=v2&at=502000`;

/** The text field of the row for new lines. */
const NEW_LINE_TEXT_FIELD_SELECTOR = "[data-new-line-text-field]";

/** The states of this part of the room “Transkription”, in the order of the overview. */
export const TRANSCRIPTION_TRANSCRIPT_STATES: readonly GalleryState[] = [
  {
    id: "transcription-transcript-default",
    design: "text-mitschreiben",
    group: "rooms/transcription",
    title: "Lines of V-02 with a line of A-01 and a photo between them, a sentence begun in the row for new lines",
    render: showAfterSteps(
      [
        { type: "B1", into: `input:has(~ ${NEW_LINE_TEXT_FIELD_SELECTOR})` },
        { type: "Die kennt hier jeden beim Vor", into: NEW_LINE_TEXT_FIELD_SELECTOR },
      ],
      showApp(VIDEO_AT_DESIGN_POINT, { getSession: async () => DESIGN_VIEW }),
    ),
  },
  {
    id: "transcription-transcript-line-editing",
    design: "text-zeile",
    group: "rooms/transcription",
    title: "A line being edited: its fields, “Zeit hierher”, “Hier teilen”, and the key bar of the edited line",
    render: showAfterSteps(
      [{ click: `[data-line-text="${EDITED_LINE_ID}"]` }],
      showApp(VIDEO_AT_DESIGN_POINT, { getSession: async () => DESIGN_VIEW }),
    ),
  },
  {
    id: "transcription-transcript-empty",
    design: "text-leer",
    group: "rooms/transcription",
    title: "A recording without lines: how transcribing works, and the way to import a transcript",
    render: showApp(`${ROOM}?source=v3`, { getSession: async () => DESIGN_VIEW }),
  },
  {
    id: "transcription-transcript-other-tracks-off",
    group: "rooms/transcription",
    title: "“Andere Spuren zeigen” switched off: only the recording's own lines",
    render: showAfterSteps(
      [{ click: 'main section header input[role="switch"]' }],
      showApp(VIDEO_AT_DESIGN_POINT, { getSession: async () => DESIGN_VIEW }),
    ),
  },
  {
    id: "transcription-transcript-unread-import",
    group: "rooms/transcription",
    title: "Imported lines not read yet: the stripe at the edge and the bar above the lines",
    render: showApp(VIDEO_AT_DESIGN_POINT, { getSession: async () => UNREAD_IMPORT_VIEW }),
  },
  {
    id: "transcription-transcript-many-lines",
    group: "rooms/transcription",
    title: "3000 lines in one recording",
    render: showApp(VIDEO_AT_DESIGN_POINT, { getSession: async () => MANY_LINES_VIEW }),
  },
  {
    id: "transcription-transcript-missing-original",
    group: "rooms/transcription",
    title: "A recording whose original is missing: lines can be read and changed, the row for new lines is off",
    render: showAfterSteps(
      [{ click: '[data-line-text="line-v4-1"]' }],
      showApp(`${ROOM}?source=v4`, { getSession: async () => MISSING_ORIGINAL_VIEW }),
    ),
  },
  {
    id: "transcription-transcript-error",
    group: "rooms/transcription",
    title: "A line that could not be created: the reason above the row, the text back in the field",
    render: showAfterSteps(
      [
        { type: "Die kennt hier jeden beim Vornamen.", into: NEW_LINE_TEXT_FIELD_SELECTOR },
        { click: `${NEW_LINE_TEXT_FIELD_SELECTOR} ~ button` },
      ],
      showApp(VIDEO_AT_DESIGN_POINT, {
        getSession: async () => DESIGN_VIEW,
        addTranscriptLine: () => Promise.reject(createFailure("main/state.projectSwitched", "state")),
      }),
    ),
  },
];
