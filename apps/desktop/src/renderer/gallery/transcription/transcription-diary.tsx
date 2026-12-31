/**
 * States of the gallery for the room “Transkription”: the sheet for typing up a diary entry. The session is
 * `DIARY_TRANSCRIPTION_VIEW` (`transcription-diary-fixture.ts`); listed in `states.tsx`.
 */
import type { ReactNode } from "react";
import type { SessionView } from "../../../shared/api.ts";
import { PDFPagePainterProvider } from "../../platform/index.ts";
import { showAfterSteps, showApp } from "../acting.tsx";
import { createFailure } from "../errors.tsx";
import { SESSION_ID } from "../fixtures.ts";
import { WindowFrame } from "../stage/index.ts";
import type { GalleryState } from "../states.tsx";
import { DIARY_ENTRY_WITHOUT_SCAN, PDF_SCAN_ID } from "../timeline/timeline-diary-fixture.ts";
import { withScanPictures } from "../timeline/timeline-diary.tsx";
import {
  createDiaryStandIns,
  getViewWithChangedDiaryEntries,
  OPEN_DIARY_ENTRY_ID,
  TRANSCRIBED_DIARY_VIEW,
  DIARY_TRANSCRIPTION_VIEW,
  WAITING_DIARY_ENTRY_ID,
} from "./transcription-diary-fixture.ts";

/** A session whose scan pages are shown turned by 90 degrees. */
const VIEW_WITH_TURNED_SCAN: SessionView = {
  ...DIARY_TRANSCRIPTION_VIEW,
  scanPages: DIARY_TRANSCRIPTION_VIEW.scanPages.map((scanPage) => ({ ...scanPage, rotationDegrees: 90 as const })),
};

/** The button “Groß ansehen” in the corner of the scan. */
const ENLARGE_BUTTON_SELECTOR = 'main section button[aria-haspopup="dialog"]';

/** The switch “Ganze Scanseite zeigen” above the sheet. */
const WHOLE_SCAN_PAGE_SWITCH_SELECTOR = 'main section input[role="switch"]';
/** The main button of the sheet (“Nächster Eintrag”, “Fertig”): the one with a key on it. */
const NEXT_BUTTON_SELECTOR = "main section button:has(kbd)";
/** The text field of the sheet. */
const TEXT_FIELD_SELECTOR = "main section textarea";
const TRANSCRIPT_SEARCH_FIELD_SELECTOR = 'main nav input[type="search"]';
/** The hit in the open diary entry, below the line that counts the hits. */
const DIARY_SEARCH_HIT_SELECTOR = `main nav output ~ a[href*="diaryEntry=${OPEN_DIARY_ENTRY_ID}"]`;

/** A session whose scan T-02 cannot be found. */
const VIEW_WITH_MISSING_SCAN: SessionView = {
  ...DIARY_TRANSCRIPTION_VIEW,
  sources: DIARY_TRANSCRIPTION_VIEW.sources.map((source) =>
    source.id === PDF_SCAN_ID ? { ...source, file: "missing" } : source,
  ),
};

/** A session with an entry without a scan after the others. */
const VIEW_WITH_DIARY_ENTRY_WITHOUT_SCAN: SessionView = {
  ...DIARY_TRANSCRIPTION_VIEW,
  diaryEntries: [
    ...DIARY_TRANSCRIPTION_VIEW.diaryEntries,
    { ...DIARY_ENTRY_WITHOUT_SCAN, diaryEntryNumberInSession: 7, notedAtPlainTimeString: "12:30" },
  ],
};

/** A long title and many references: K 2 with a long name, and eight more context items the entry refers to. */
const MANY_CONTEXT_COUNT = 8;
const VIEW_WITH_MANY_REFS: SessionView = (() => {
  const longTitle = "Lageplan der Stände vor und nach der Verlegung der Feuerwehrzufahrt im Frühjahr";
  const extraContext = Array.from({ length: MANY_CONTEXT_COUNT }, (_, index) => ({
    ...DIARY_TRANSCRIPTION_VIEW.context[0]!,
    key: `entry:e-extra-context-${index}`,
    diaryEntryId: `e-extra-context-${index}`,
    contextPosition: index + 3,
    title: `Standliste ${2019 + index}`,
  }));
  const context = [
    ...DIARY_TRANSCRIPTION_VIEW.context.map((item) =>
      item.contextPosition === 2 ? { ...item, title: longTitle } : item,
    ),
    ...extraContext,
  ];
  return {
    ...getViewWithChangedDiaryEntries(DIARY_TRANSCRIPTION_VIEW, {
      [OPEN_DIARY_ENTRY_ID]: { refs: context.slice(1).map((item) => item.key) },
    }),
    context,
  };
})();

const SHOW_DEFAULT_SHEET = showSheet();

/** The states of this part of the room “Transkription”, in the order of the overview. */
export const TRANSCRIPTION_DIARY_STATES: readonly GalleryState[] = [
  {
    id: "transcription-diary-default",
    design: "text-tagebuch",
    group: "rooms/transcription",
    title:
      "Diary transcription sheet: the framed part of T-02 · 2 on the left, its full text on the right, “Danach:” below",
    render: showSheet(),
  },
  {
    id: "transcription-diary-whole-page",
    design: "text-tagebuch-seite",
    group: "rooms/transcription",
    title:
      "Diary transcription sheet with “Ganze Scanseite zeigen” on: the double page with all frames, the open one marked",
    render: showAfterSteps([{ click: WHOLE_SCAN_PAGE_SWITCH_SELECTOR }], showSheet()),
  },
  {
    id: "transcription-diary-window-2560x1340",
    group: "rooms/transcription",
    title: "Diary transcription sheet in a large window: the framed part as large as fits into the height",
    render: () => (
      <WindowFrame width={2560} height={1340}>
        {SHOW_DEFAULT_SHEET()}
      </WindowFrame>
    ),
  },
  {
    id: "transcription-diary-many-entries",
    group: "rooms/transcription",
    title: "Diary transcription sheet of a scan with 33 entries: the strip of tiles shows how much of each is typed up",
    render: showSheet(getViewWithExtraDiaryEntries(30)),
  },
  {
    id: "transcription-diary-150-entries",
    group: "rooms/transcription",
    title: "Diary transcription sheet of a scan with 150 entries, number 122 open: the strip scrolls to it",
    render: showSheet(getViewWithExtraDiaryEntries(147), "e-extra-119"),
  },
  {
    id: "transcription-diary-done",
    design: "text-abgetippt",
    group: "rooms/transcription",
    title:
      "Diary transcription sheet after “Fertig”: the tally below the sheet, “Weiter zur Vorschau” is the header's main button",
    render: showAfterSteps([{ click: NEXT_BUTTON_SELECTOR }], showSheet(TRANSCRIBED_DIARY_VIEW)),
  },
  {
    id: "transcription-diary-scan-only",
    group: "rooms/transcription",
    title: "Diary transcription sheet of an entry kept as “Nur Scan”: no text field",
    render: showSheet(
      getViewWithChangedDiaryEntries(DIARY_TRANSCRIPTION_VIEW, {
        [OPEN_DIARY_ENTRY_ID]: { diaryEntryMode: "scan", fullText: "" },
      }),
    ),
  },
  {
    id: "transcription-diary-search-hit-several-words",
    group: "rooms/transcription",
    title:
      "Diary transcription sheet after a search hit for several words that stand side by side: all of them selected in the text",
    render: showAfterSteps(
      [
        { type: "blumenstand früher der", into: TRANSCRIPT_SEARCH_FIELD_SELECTOR },
        { click: DIARY_SEARCH_HIT_SELECTOR },
      ],
      showSheet(),
    ),
  },
  {
    id: "transcription-diary-search-hit-in-other-entry-mode",
    group: "rooms/transcription",
    title:
      "Diary transcription sheet after a search hit in the full text while “Kurzform” is chosen: the note with the word found, above the field",
    render: showAfterSteps(
      [{ type: "Blumenstand", into: TRANSCRIPT_SEARCH_FIELD_SELECTOR }, { click: DIARY_SEARCH_HIT_SELECTOR }],
      showSheet(
        getViewWithChangedDiaryEntries(DIARY_TRANSCRIPTION_VIEW, {
          [OPEN_DIARY_ENTRY_ID]: { diaryEntryMode: "short", shortText: "Testperson B erklärt den neuen Standplan." },
        }),
      ),
    ),
  },
  {
    id: "transcription-diary-untouched",
    group: "rooms/transcription",
    title:
      "Diary transcription sheet of an entry nobody touched: “Volltext” chosen, the field empty, nothing saved yet",
    render: showSheet(DIARY_TRANSCRIPTION_VIEW, WAITING_DIARY_ENTRY_ID),
  },
  {
    id: "transcription-diary-no-scan",
    group: "rooms/transcription",
    title: "Diary transcription sheet of an entry without a scan: the sentence in the scan's place, the switch off",
    render: showSheet(VIEW_WITH_DIARY_ENTRY_WITHOUT_SCAN, DIARY_ENTRY_WITHOUT_SCAN.id),
  },
  {
    id: "transcription-diary-untimed",
    group: "rooms/transcription",
    title: "Diary transcription sheet of an entry without a time: it says that the session transcript leaves it out",
    render: showSheet(
      getViewWithChangedDiaryEntries(DIARY_TRANSCRIPTION_VIEW, {
        [OPEN_DIARY_ENTRY_ID]: { notedAtPlainTimeString: null },
      }),
    ),
  },
  {
    id: "transcription-diary-broken-scan",
    group: "rooms/transcription",
    title: "Diary transcription sheet with a scan page that cannot be drawn: the sentence with “Erneut laden”",
    render: withScanPictures(
      withBrokenPDF(
        showApp(getRoomPath(OPEN_DIARY_ENTRY_ID), {
          getSession: async () => VIEW_WITH_TURNED_SCAN,
          ...createDiaryStandIns(VIEW_WITH_TURNED_SCAN),
        }),
      ),
    ),
  },
  {
    id: "transcription-diary-large-turned",
    group: "rooms/transcription",
    title: "The scan page shown large from the diary transcription sheet, turned as the project shows it",
    render: showAfterSteps([{ click: ENLARGE_BUTTON_SELECTOR }], showSheet(VIEW_WITH_TURNED_SCAN)),
  },
  {
    id: "transcription-diary-missing-original",
    group: "rooms/transcription",
    title:
      "Diary transcription sheet while the scan's original is missing: the note with the way to “Material”, the text stays",
    render: showSheet(VIEW_WITH_MISSING_SCAN),
  },
  {
    id: "transcription-diary-save-error",
    group: "rooms/transcription",
    title: "Diary transcription sheet after saving failed: the error with “Noch einmal”, going on is off",
    render: showAfterSteps(
      [{ type: "Gespräch mit Testperson B.", into: TEXT_FIELD_SELECTOR }, { leave: TEXT_FIELD_SELECTOR }],
      showSheet(DIARY_TRANSCRIPTION_VIEW, OPEN_DIARY_ENTRY_ID, {
        patchDiaryEntry: () => Promise.reject(createFailure("main/state.cannotOpen", "outside")),
      }),
    ),
  },
  {
    id: "transcription-diary-many-refs",
    group: "rooms/transcription",
    title: "Diary transcription sheet of an entry that refers to many context items, one with a long title",
    render: showSheet(VIEW_WITH_MANY_REFS),
  },
];

/** The diary transcription sheet of an entry of a session, with the stand-ins of the sheet's calls. */
function showSheet(
  sessionView: SessionView = DIARY_TRANSCRIPTION_VIEW,
  diaryEntryId: string = OPEN_DIARY_ENTRY_ID,
  calls: Parameters<typeof showApp>[1] = {},
) {
  return withScanPictures(
    showApp(getRoomPath(diaryEntryId), {
      getSession: async () => sessionView,
      ...createDiaryStandIns(sessionView),
      ...calls,
    }),
  );
}

function getRoomPath(diaryEntryId: string) {
  return `/session/${SESSION_ID}/transcription?diaryEntry=${diaryEntryId}`;
}

/** The same sheet with a PDF scan whose pages cannot be drawn. */
function withBrokenPDF(render: () => ReactNode) {
  return () => (
    <PDFPagePainterProvider value={() => Promise.reject(createFailure("main/state.cannotOpen", "outside"))}>
      {render()}
    </PDFPagePainterProvider>
  );
}

/** A scan with that many more entries, most of them typed up as “Kurzform”: what the strip of tiles is for. */
function getViewWithExtraDiaryEntries(extraDiaryEntryCount: number): SessionView {
  const openDiaryEntry = DIARY_TRANSCRIPTION_VIEW.diaryEntries.find(({ id }) => id === OPEN_DIARY_ENTRY_ID)!;
  const extraDiaryEntries = Array.from({ length: extraDiaryEntryCount }, (_, index) => ({
    ...openDiaryEntry,
    id: `e-extra-${index}`,
    diaryEntryNumberInSession: openDiaryEntry.diaryEntryNumberInSession + index + 1,
    diaryEntryMode: index < 12 ? ("full" as const) : index % 9 === 0 ? ("scan" as const) : ("short" as const),
    shortText: "Gespräch über den neuen Standplan.",
    isTranscribed: index !== 25,
  }));
  return {
    ...DIARY_TRANSCRIPTION_VIEW,
    diaryEntries: DIARY_TRANSCRIPTION_VIEW.diaryEntries.flatMap((diaryEntry) =>
      diaryEntry.id === OPEN_DIARY_ENTRY_ID ? [diaryEntry, ...extraDiaryEntries] : [diaryEntry],
    ),
  };
}
