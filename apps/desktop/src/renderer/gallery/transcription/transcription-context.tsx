/**
 * States of the gallery for the room “Transkription”: context items opened. A text without a scan and a frame on a scan
 * open in the diary transcription sheet, a file kept as context in its own sheet. The design shows no screen for them;
 * they follow `text-tagebuch`. The session is `DIARY_TRANSCRIPTION_VIEW` (`transcription-diary-fixture.ts`).
 */
import type { SessionView } from "../../../shared/api/index.ts";
import { showAfterSteps, showApp } from "../acting.tsx";
import { SESSION_ID } from "../fixtures/index.ts";
import { withScanPictures } from "../timeline/index.ts";
import {
  CONTEXT_PHOTO_ID,
  CONTEXT_TEXT_DIARY_ENTRY_ID,
  createDiaryStandIns,
  FRAMED_CONTEXT_DIARY_ENTRY_ID,
  DIARY_TRANSCRIPTION_VIEW,
  VIEW_WITH_CONTEXT_FILE,
} from "./transcription-diary-fixture.ts";
import type { GalleryState } from "../galleryState.ts";

const ROOM = `/session/${SESSION_ID}/transcription`;

/** The session with a context text that was just made: no title, no text. */
const NEW_CONTEXT_TEXT_ID = "e-new-context-text";
const VIEW_WITH_NEW_CONTEXT_TEXT: SessionView = {
  ...DIARY_TRANSCRIPTION_VIEW,
  diaryEntries: [
    ...DIARY_TRANSCRIPTION_VIEW.diaryEntries,
    {
      ...DIARY_TRANSCRIPTION_VIEW.diaryEntries.find((diaryEntry) => diaryEntry.id === CONTEXT_TEXT_DIARY_ENTRY_ID)!,
      id: NEW_CONTEXT_TEXT_ID,
      label: "K 3",
      title: "",
      fullText: "",
      contextPosition: 3,
    },
  ],
  context: [
    ...DIARY_TRANSCRIPTION_VIEW.context,
    {
      ...DIARY_TRANSCRIPTION_VIEW.context[0]!,
      key: `entry:${NEW_CONTEXT_TEXT_ID}`,
      diaryEntryId: NEW_CONTEXT_TEXT_ID,
      contextPosition: 3,
      title: "",
      text: "",
    },
  ],
};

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

/** The room at an address, with drawn pages for the scans and the stand-ins of the sheets' calls. */
function showRoom(search: string, sessionView: SessionView = DIARY_TRANSCRIPTION_VIEW) {
  return withScanPictures(
    showApp(`${ROOM}?${search}`, { getSession: async () => sessionView, ...createDiaryStandIns(sessionView) }),
  );
}
