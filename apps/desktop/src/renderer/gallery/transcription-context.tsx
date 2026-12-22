/**
 * States of the gallery for the room “Transkription”: context items opened. A text without a scan and a frame on a
 * scan open in the typing-up sheet, a file kept as context in its own sheet. The design shows no screen for them; they
 * follow `text-tagebuch`. The session is `TYPING_UP_VIEW` (`transcription-diary-fixture.ts`).
 */
import type { ContextView, SessionView } from "../../shared/api.ts";
import { showAfterSteps, showApp } from "./acting.tsx";
import { SESSION_ID } from "./fixtures.ts";
import type { GalleryState } from "./states.tsx";
import { withScanPictures } from "./timeline-diary.tsx";
import {
  CONTEXT_TEXT_DIARY_ENTRY_ID,
  createDiaryStandIns,
  FRAMED_CONTEXT_DIARY_ENTRY_ID,
  OPEN_DIARY_ENTRY_ID,
  TYPING_UP_VIEW,
} from "./transcription-diary-fixture.ts";

const ROOM = `/session/${SESSION_ID}/transcription`;

/** The photo kept as context in these states: F-001. */
const CONTEXT_PHOTO_ID = "f1";

/** K 3: the photo, with a title, “Entstanden” and a mention. */
const PHOTO_CONTEXT: ContextView = {
  ...TYPING_UP_VIEW.context[0]!,
  key: `source:${CONTEXT_PHOTO_ID}`,
  position: 3,
  diaryEntryId: null,
  sourceId: CONTEXT_PHOTO_ID,
  kind: "photo",
  title: "Aushang am Eingang",
  mode: "scan",
  text: "",
  textEditable: false,
  made: "hängt seit dem Frühjahr, fotografiert beim ersten Besuch",
  canReturn: true,
  mentionedBy: [{ diaryEntryId: OPEN_DIARY_ENTRY_ID, number: 4, notedAtPlainTimeString: "10:56", scanId: null }],
  thumbnail: { sourceId: CONTEXT_PHOTO_ID, frame: null, previewable: true, isPDF: false },
};

/** The session with the photo F-001 kept as context. */
const VIEW_WITH_CONTEXT_FILE: SessionView = { ...TYPING_UP_VIEW, context: [...TYPING_UP_VIEW.context, PHOTO_CONTEXT] };

/** The session with a context text that was just made: no title, no text. */
const NEW_CONTEXT_TEXT_ID = "e-new-context-text";
const VIEW_WITH_NEW_CONTEXT_TEXT: SessionView = {
  ...TYPING_UP_VIEW,
  diaryEntries: [
    ...TYPING_UP_VIEW.diaryEntries,
    {
      ...TYPING_UP_VIEW.diaryEntries.find((diaryEntry) => diaryEntry.id === CONTEXT_TEXT_DIARY_ENTRY_ID)!,
      id: NEW_CONTEXT_TEXT_ID,
      label: "K 3",
      title: "",
      fullText: "",
      contextPosition: 3,
    },
  ],
  context: [
    ...TYPING_UP_VIEW.context,
    {
      ...TYPING_UP_VIEW.context[0]!,
      key: `entry:${NEW_CONTEXT_TEXT_ID}`,
      diaryEntryId: NEW_CONTEXT_TEXT_ID,
      position: 3,
      title: "",
      text: "",
    },
  ],
};

/** The room at an address, with drawn pages for the scans and the stand-ins of the sheets' calls. */
const showRoom = (search: string, sessionView: SessionView = TYPING_UP_VIEW) =>
  withScanPictures(
    showApp(`${ROOM}?${search}`, { getSession: async () => sessionView, ...createDiaryStandIns(sessionView) }),
  );

/** The button “Text löschen…” of a context text: the one button of the sheet that opens a dialog and is no icon. */
const DELETE_TEXT_BUTTON_SELECTOR = 'main section button[aria-haspopup="dialog"]:not([aria-label])';

/** The states of this part of the room “Transkription”, in the order of the overview. */
export const TRANSCRIPTION_CONTEXT_STATES: readonly GalleryState[] = [
  {
    id: "transcription-context-text",
    group: "rooms/transcription",
    title: "Context text without a scan (K 1): title and text, “Erwähnt in”, “Text löschen…”",
    render: showRoom(`diaryEntry=${CONTEXT_TEXT_DIARY_ENTRY_ID}`),
  },
  {
    id: "transcription-context-text-new",
    group: "rooms/transcription",
    title: "Context text just made with “Kontext schreiben, ohne Scan”: empty, the focus in the title",
    render: showRoom(`diaryEntry=${NEW_CONTEXT_TEXT_ID}`, VIEW_WITH_NEW_CONTEXT_TEXT),
  },
  {
    id: "transcription-context-text-delete",
    group: "rooms/transcription",
    title: "Context text: the question before “Text löschen…” deletes it",
    render: showAfterSteps(
      [{ click: DELETE_TEXT_BUTTON_SELECTOR }],
      showRoom(`diaryEntry=${CONTEXT_TEXT_DIARY_ENTRY_ID}`),
    ),
  },
  {
    id: "transcription-context-frame",
    group: "rooms/transcription",
    title: "Context item framed on a scan (K 2): the framed part, title, the choice of form, “Erwähnt in”",
    render: showRoom(`diaryEntry=${FRAMED_CONTEXT_DIARY_ENTRY_ID}`),
  },
  {
    id: "transcription-context-file",
    group: "rooms/transcription",
    title: "File kept as context (K 3, a photo): the picture, “Titel”, “Entstanden”, “Erwähnt in”",
    render: showRoom(`source=${CONTEXT_PHOTO_ID}`, VIEW_WITH_CONTEXT_FILE),
  },
];
