/**
 * States of the gallery for the notes on a file in the playback column of the room “Transkription”: as the design shows
 * them (`text-mitschreiben`), the fields of a new note and of one being changed, and what is there without notes,
 * without the original, with many and long notes, for a recording off the time axis, and when storing fails.
 */
import { MINUTE_DURATION_MS } from "@feldspur/core/time";
import type { SessionView, SourceNoteView } from "../../../shared/api/index.ts";
import type { Platform } from "../../platform/index.ts";
import { showAfterSteps, showApp, type GalleryStep } from "../acting.tsx";
import { createFailure } from "../errors.tsx";
import { SESSION_ID } from "../fixtures/index.ts";
import { createPeaksWithLoudMoment, withPlayableRecordings } from "../timeline/index.ts";
import { TRANSCRIPTION_VIEW } from "./transcription-fixture.ts";
import type { GalleryState } from "../galleryState.ts";

/** The two notes of the design on V-02, and one on another recording that must not show. */
const NOTES: SourceNoteView[] = [
  {
    id: "note-market",
    sourceId: "v2",
    fromMediaMs: null,
    toMediaMs: null,
    text: "Namen der Marktaufsicht prüfen",
    done: true,
  },
  {
    id: "note-move",
    sourceId: "v2",
    fromMediaMs: 14 * MINUTE_DURATION_MS,
    toMediaMs: 18.9 * MINUTE_DURATION_MS,
    text: "noch mitschreiben, Händlerin erzählt vom Umzug",
    done: false,
  },
  { id: "note-other", sourceId: "a1", fromMediaMs: 0, toMediaMs: null, text: "Andere Datei", done: false },
];

/** Many notes, some long, one a single point, one within a minute, one without a space to break at. */
const MANY_NOTES: SourceNoteView[] = [
  ...NOTES,
  ...Array.from({ length: 8 }, (_, noteIndex) => ({
    id: `note-many-${noteIndex}`,
    sourceId: "v2",
    fromMediaMs: noteIndex * MINUTE_DURATION_MS + 5_000,
    toMediaMs: noteIndex % 2 === 0 ? null : noteIndex * MINUTE_DURATION_MS + 40_000,
    text:
      noteIndex % 3 === 0
        ? "Hier reden zwei gleichzeitig, B2 ist kaum zu verstehen; mit der Aufnahme des Rekorders vergleichen, dort steht das Mikrofon näher, und danach die Sprecherkürzel der ganzen Stelle prüfen"
        : "B2 schwer verständlich",
    done: noteIndex % 4 === 3,
  })),
  {
    id: "note-word",
    sourceId: "v2",
    fromMediaMs: null,
    toMediaMs: null,
    text: "Marktaufsichtsgenehmigungsverfahrensbeschleunigungsantragsformularnummernverzeichnis",
    done: false,
  },
];

/** Where the made-up waveform above the notes has its loud moment, in ms from the start of the file. */
const LOUD_MOMENT_MEDIA_MS = 500_000;

const OPEN_NEW_NOTE: GalleryStep = { click: "[data-new-note-link]" };
const OPEN_FIRST_NOTE: GalleryStep = { click: "[data-source-notes] li:first-child button[aria-description]" };
const NEW_NOTE_TEXT = "[data-source-notes] > div textarea";
/** “Von: hier” and “Bis: hier” of the new note, in this order: the end can only be set once the start is. */
const SET_NEW_NOTE_START: GalleryStep = { click: "[data-source-notes] > div fieldset > span:first-of-type > button" };

/** The states of this part of the room “Transkription”, in the order of the overview. */
export const TRANSCRIPTION_NOTES_STATES: readonly GalleryState[] = [
  {
    id: "transcription-notes-default",
    group: "rooms/transcription",
    title: "Notes on a recording: one with a range, one done",
    design: "text-mitschreiben",
    render: showNotes(withNotes(NOTES)),
  },
  {
    id: "transcription-notes-new",
    group: "rooms/transcription",
    title: "A new note with its start set and a text typed",
    render: showNotes(withNotes(NOTES), [
      OPEN_NEW_NOTE,
      SET_NEW_NOTE_START,
      { type: "Zweite Händlerin fragen, seit wann die Zufahrt frei bleiben muss", into: NEW_NOTE_TEXT },
    ]),
  },
  {
    id: "transcription-notes-editing",
    group: "rooms/transcription",
    title: "A note being changed, with both ends of its range",
    render: showNotes(withNotes(NOTES), [OPEN_FIRST_NOTE]),
  },
  {
    id: "transcription-notes-empty",
    group: "rooms/transcription",
    title: "A recording without notes: the link and the hint",
    render: showNotes(withNotes([])),
  },
  {
    id: "transcription-notes-many",
    group: "rooms/transcription",
    title: "Many notes, some long, single points and ranges within a minute",
    render: showNotes(withNotes(MANY_NOTES)),
  },
  {
    id: "transcription-notes-off-axis",
    group: "rooms/transcription",
    title: "Notes on a recording without a place on the time axis: points in the file instead of times",
    render: showNotes(withNotes(NOTES, { sources: withChangedVideo({ startPlainDateTimeMs: null }) })),
  },
  {
    id: "transcription-notes-missing-original",
    group: "rooms/transcription",
    title: "A new note while the original is missing: no point to set",
    render: showNotes(withNotes(NOTES, { sources: withChangedVideo({ file: "missing" }) }), [OPEN_NEW_NOTE]),
  },
  {
    id: "transcription-notes-error",
    group: "rooms/transcription",
    title: "A new note that could not be stored: the text stays in its field",
    render: showNotes(
      withNotes([]),
      [
        OPEN_NEW_NOTE,
        { type: "Diese Notiz geht nicht verloren", into: NEW_NOTE_TEXT },
        { click: "[data-source-notes] button[type=submit]:enabled" },
        { click: "[data-toast]" },
      ],
      { addSourceNote: () => Promise.reject(createFailure("main/notes.noteEmpty", "input")) },
    ),
  },
];

/** The session of the room with other notes. */
function withNotes(sourceNotes: SourceNoteView[], changed: Partial<SessionView> = {}): SessionView {
  return {
    ...TRANSCRIPTION_VIEW,
    sourceNotes,
    ...changed,
  };
}

/** The room at V-02 with these notes, after some steps. */
function showNotes(sessionView: SessionView, steps: readonly GalleryStep[] = [], calls: Partial<Platform> = {}) {
  return showAfterSteps(
    steps,
    withPlayableRecordings(
      showApp(`/session/${SESSION_ID}/transcription?source=v2&at=502000`, {
        getSession: async () => sessionView,
        getWaveformPeaks: async (_sourceId, fromMediaMs, toMediaMs, bucketCount) =>
          createPeaksWithLoudMoment(fromMediaMs, toMediaMs, bucketCount, {
            loudMomentMediaMs: LOUD_MOMENT_MEDIA_MS,
            loudness: 1,
          }),
        ...calls,
      }),
    ),
  );
}

/** V-02 with other facts about the file. */
function withChangedVideo(changed: Partial<SessionView["sources"][number]>): SessionView["sources"] {
  return TRANSCRIPTION_VIEW.sources.map((source) => (source.id === "v2" ? { ...source, ...changed } : source));
}
