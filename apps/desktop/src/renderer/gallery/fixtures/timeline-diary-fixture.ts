/**
 * The session of the gallery with a field diary as the design `zeitachse-tagebuch` shows it: the scan T-01
 * (`Tagebuch_S1.jpg`, one page) and the scan T-02 (`Heft_Markt.pdf`) with the scan pages S. 2–3, 4–5, 6–7, 8 and A1,
 * three entries with a time, one context entry and three scan pages still open. Shared by the states in
 * `timeline-diary.tsx` and the tests of the task “Tagebuch”. All made up.
 */
import type { DiaryEntryView, ScanPageView, SessionView } from "../../../shared/api/index.ts";
import { SESSION_VIEW } from "./session-fixture.ts";
import { getSessionPlainDateTimeMs } from "./material-fixture.ts";

/** The scan with one page, an image. */
export const IMAGE_SCAN_ID = "t1";
/** The scan with five scan pages, a PDF. */
export const PDF_SCAN_ID = "t2";

/** What every entry of the fixture has in common: nothing typed up, no context details, nothing confirmed. */
const DIARY_ENTRY_BASE = {
  lookbackMinutes: null,
  diaryEntryMode: "scan",
  shortText: "",
  fullText: "",
  role: "timeline",
  diaryEntryKind: "timed",
  marginNoteOfDiaryEntryId: null,
  marginNoteIds: [],
  isEndConfirmed: false,
  isTranscribed: false,
  continuation: null,
  title: "",
  contextMade: "",
  refs: [],
  contextPosition: null,
} as const satisfies Partial<DiaryEntryView>;

/** The entry on the image scan. */
export const DIARY_ENTRY_ON_IMAGE = createTimedDiaryEntry(
  {
    id: "e1",
    diaryEntryNumberInSession: 1,
    label: "T-01 · 1",
    frames: [
      {
        sourceId: IMAGE_SCAN_ID,
        scanPageIndex: 0,
        diaryPageNumber: null,
        diaryPageLabel: "1",
        x: 0.1,
        y: 0.11,
        width: 0.8,
        height: 0.32,
      },
    ],
  },
  10,
  8,
);

/** The first entry on the double page S. 2–3: upper left, noted at 10:23. */
export const FIRST_DIARY_ENTRY_ON_SCAN_SPREAD = createTimedDiaryEntry(
  {
    id: "e-spread-1",
    diaryEntryNumberInSession: 2,
    label: "T-02 · 1",
    frames: [
      {
        sourceId: PDF_SCAN_ID,
        scanPageIndex: 0,
        diaryPageNumber: null,
        diaryPageLabel: "2",
        x: 0.066,
        y: 0.123,
        width: 0.4,
        height: 0.214,
      },
    ],
  },
  10,
  23,
);

/** The context entry on S. 2: the site plan, without a time. */
export const CONTEXT_DIARY_ENTRY_ON_SCAN_SPREAD: DiaryEntryView = {
  ...DIARY_ENTRY_BASE,
  id: "e-spread-context",
  diaryEntryNumberInSession: 3,
  label: "K 2",
  notedAtPlainTimeString: null,
  lookbackRange: null,
  role: "context",
  diaryEntryKind: "context",
  title: "Lageplan",
  contextPosition: 2,
  frames: [
    {
      sourceId: PDF_SCAN_ID,
      scanPageIndex: 0,
      diaryPageNumber: null,
      diaryPageLabel: "2",
      x: 0.071,
      y: 0.383,
      width: 0.357,
      height: 0.247,
    },
  ],
};

/** The entry that fills S. 3 down to its edge, noted at 10:56: it is asked whether it goes on on S. 4. */
export const DIARY_ENTRY_REACHING_EDGE: DiaryEntryView = {
  ...createTimedDiaryEntry(
    {
      id: "e2",
      diaryEntryNumberInSession: 4,
      label: "T-02 · 2",
      frames: [
        {
          sourceId: PDF_SCAN_ID,
          scanPageIndex: 0,
          diaryPageNumber: null,
          diaryPageLabel: "3",
          x: 0.577,
          y: 0.119,
          width: 0.406,
          height: 0.881,
        },
      ],
    },
    10,
    56,
  ),
  continuation: { nextSourceId: PDF_SCAN_ID, nextScanPageIndex: 1, nextDiaryPageLabel: "4" },
};

/** The entry on S. 4–5, noted at 11:20. */
const DIARY_ENTRY_ON_SECOND_SCAN_SPREAD = createTimedDiaryEntry(
  {
    id: "e-spread-3",
    diaryEntryNumberInSession: 5,
    label: "T-02 · 3",
    frames: [
      {
        sourceId: PDF_SCAN_ID,
        scanPageIndex: 1,
        diaryPageNumber: null,
        diaryPageLabel: "5",
        x: 0.577,
        y: 0.119,
        width: 0.4,
        height: 0.3,
      },
    ],
  },
  11,
  20,
);

/** The scan pages of both scans, as the design's list at the left shows them. */
const SCAN_PAGES: ScanPageView[] = [
  {
    ...createOpenScanPage(0, "1", false),
    sourceId: IMAGE_SCAN_ID,
    ownDiaryPageLabel: "1",
    diaryEntryIds: [DIARY_ENTRY_ON_IMAGE.id],
    state: "done",
  },
  {
    ...createOpenScanPage(0, "2–3", true),
    ownDiaryPageLabel: "2–3",
    diaryEntryIds: [
      FIRST_DIARY_ENTRY_ON_SCAN_SPREAD.id,
      CONTEXT_DIARY_ENTRY_ON_SCAN_SPREAD.id,
      DIARY_ENTRY_REACHING_EDGE.id,
    ],
    state: "done",
  },
  { ...createOpenScanPage(1, "4–5", true), diaryEntryIds: [DIARY_ENTRY_ON_SECOND_SCAN_SPREAD.id], state: "done" },
  createOpenScanPage(2, "6–7", true),
  { ...createOpenScanPage(3, "8", false), ownDiaryPageLabel: "8" },
  { ...createOpenScanPage(4, "A1", false), ownDiaryPageLabel: "A1" },
];

/** The file names of the two scans as the design shows them. */
const SCAN_FILE_NAMES: Record<string, string> = { [IMAGE_SCAN_ID]: "Tagebuch_S1.jpg", [PDF_SCAN_ID]: "Heft_Markt.pdf" };

/**
 * The session with its field diary: two scans, six scan pages (three of them open), four entries on them, one after.
 */
export const DIARY_VIEW: SessionView = {
  ...SESSION_VIEW,
  sources: SESSION_VIEW.sources.map((source) =>
    source.id in SCAN_FILE_NAMES
      ? { ...source, fileName: SCAN_FILE_NAMES[source.id]!, previewable: true, placementStatus: "ok", role: "timeline" }
      : source,
  ),
  diaryEntries: [
    DIARY_ENTRY_ON_IMAGE,
    FIRST_DIARY_ENTRY_ON_SCAN_SPREAD,
    CONTEXT_DIARY_ENTRY_ON_SCAN_SPREAD,
    DIARY_ENTRY_REACHING_EDGE,
    DIARY_ENTRY_ON_SECOND_SCAN_SPREAD,
  ],
  scanPages: SCAN_PAGES,
};

/** An entry „Mit Uhrzeit“ without a scan and still without a time, as “+ Eintrag ohne Scan” creates it. */
export const DIARY_ENTRY_WITHOUT_SCAN: DiaryEntryView = {
  ...DIARY_ENTRY_BASE,
  id: "e-without-scan",
  diaryEntryNumberInSession: 6,
  label: "T · 1",
  notedAtPlainTimeString: null,
  lookbackRange: null,
  frames: [],
};

/** The same session with one entry without a scan. */
export const DIARY_VIEW_WITH_DIARY_ENTRY_WITHOUT_SCAN: SessionView = {
  ...DIARY_VIEW,
  diaryEntries: [...DIARY_VIEW.diaryEntries, DIARY_ENTRY_WITHOUT_SCAN],
};

/** Entries noted a few minutes apart: each looks back a quarter of an hour, so their bars on the track overlap. */
const DIARY_ENTRIES_NOTED_CLOSE_TOGETHER = [26, 29, 33].map((notedAtMinute, index) =>
  createTimedDiaryEntry(
    {
      id: `e-close-${index}`,
      diaryEntryNumberInSession: 7 + index,
      label: `T-02 · ${4 + index}`,
      frames: [
        {
          sourceId: PDF_SCAN_ID,
          scanPageIndex: 2,
          diaryPageNumber: null,
          diaryPageLabel: "6",
          x: 0.1,
          y: 0.1 + index * 0.2,
          width: 0.4,
          height: 0.15,
        },
      ],
    },
    10,
    notedAtMinute,
  ),
);

/** The same session with three more entries noted within minutes of T-02 · 1, overlapping on the track “Tagebuch”. */
export const DIARY_VIEW_WITH_OVERLAPPING_DIARY_ENTRIES: SessionView = {
  ...DIARY_VIEW,
  diaryEntries: [...DIARY_VIEW.diaryEntries, ...DIARY_ENTRIES_NOTED_CLOSE_TOGETHER],
};

/** An entry „Mit Uhrzeit“ noted at the given time, looking back a quarter of an hour. */
function createTimedDiaryEntry(
  diaryEntry: Pick<DiaryEntryView, "id" | "diaryEntryNumberInSession" | "label" | "frames">,
  notedAtHour: number,
  notedAtMinute: number,
): DiaryEntryView {
  return {
    ...DIARY_ENTRY_BASE,
    ...diaryEntry,
    notedAtPlainTimeString: `${notedAtHour}:${String(notedAtMinute).padStart(2, "0")}`,
    lookbackRange: {
      startPlainDateTimeMs: getSessionPlainDateTimeMs(notedAtHour, notedAtMinute - 15),
      endPlainDateTimeMs: getSessionPlainDateTimeMs(notedAtHour, notedAtMinute),
    },
  };
}

/** A scan page of the PDF on which nothing is entered or drawn yet. */
function createOpenScanPage(scanPageIndex: number, diaryPageLabel: string, isScanSpread: boolean): ScanPageView {
  return {
    sourceId: PDF_SCAN_ID,
    scanPageIndex,
    diaryPageLabel,
    ownDiaryPageLabel: null,
    isScanSpread,
    rotationDegrees: 0,
    hasNoDiaryEntry: false,
    diaryEntryIds: [],
    continuedDiaryEntryIds: [],
    state: "open",
  };
}
