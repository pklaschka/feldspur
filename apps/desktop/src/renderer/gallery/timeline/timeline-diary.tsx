/**
 * States of the gallery for the task “Tagebuch” of the room “Zeitachse”: a scanned double page with the frames of its
 * entries and the card of the selected one, one half of it in full width, a further frame of an entry about to be
 * drawn, a scan page still open, the card of a context entry, and the entries without a scan. The session is
 * `DIARY_VIEW` (`timeline-diary-fixture.ts`).
 */
import type { ReactNode } from "react";
import type { SessionView } from "../../../shared/api.ts";
import { MediaAddressProvider, PDFPagePainterProvider } from "../../platform/index.ts";
import { MAGNIFIED_AREA_SELECTOR, showAfterSteps, showApp, showInNarrowWindow } from "../acting.tsx";
import { SESSION_ID } from "../fixtures.ts";
import type { GalleryState } from "../states.tsx";
import {
  CONTEXT_DIARY_ENTRY_ON_SCAN_SPREAD,
  DIARY_VIEW,
  DIARY_VIEW_WITH_DIARY_ENTRY_WITHOUT_SCAN,
  DIARY_VIEW_WITH_OVERLAPPING_DIARY_ENTRIES,
  DIARY_ENTRY_REACHING_EDGE,
  DIARY_ENTRY_WITHOUT_SCAN,
  FIRST_DIARY_ENTRY_ON_SCAN_SPREAD,
  PDF_SCAN_ID,
} from "./timeline-diary-fixture.ts";

const DIARY_TASK = `/session/${SESSION_ID}/timeline/diary`;
/** The double page S. 2–3 of the PDF scan, the scan page the design shows. */
const SCAN_SPREAD = `${DIARY_TASK}?scan=${PDF_SCAN_ID}&scanPageIndex=0`;

/** A scanned single page and a scanned double page, drawn: in place of every image scan and every PDF page. */
const PAGE_PICTURE_ADDRESS = new URL("../diary-page.svg", import.meta.url).href;
const SCAN_SPREAD_PICTURE_ADDRESS = new URL("../diary-spread.svg", import.meta.url).href;

/** The choice “Rechts” of the switch “Beide Seiten | Links | Rechts” above the scan: its third radio button. */
const RIGHT_SIDE_SELECTOR = 'main section [role="radiogroup"] label:nth-of-type(3)';

/**
 * The link “Seitenzählung…” above the scan (the other link that opens a dialog, “Wie funktioniert das?”, is an
 * invoker).
 */
const PAGE_NUMBERING_LINK_SELECTOR = 'main button[aria-haspopup="dialog"]:not([commandfor])';

/** The button “Lupe” above the scan: the one toggle button with a key (the flags of the frames are toggles too). */
const MAGNIFIER_BUTTON_SELECTOR = "main button[aria-pressed][aria-keyshortcuts]";

/** Where the pointer stands on the scan page under the magnifier, as a fraction of the page's width. */
const POINTED_PAGE_FRACTION = 0.7;

/** The link “Weiteren Rahmen ziehen” on the card of the selected entry: the one toggle button in the card. */
const EXTRA_FRAME_LINK_SELECTOR = "main article button[aria-pressed]";

/** From this scan page on the PDF of the fixture shows single pages (S. 8, S. A1); before it double pages. */
const FIRST_SINGLE_PAGE_INDEX = 3;

/** The states of the task “Tagebuch”. */
export const TIMELINE_DIARY_STATES: GalleryState[] = [
  {
    id: "timeline-diary-scan-page",
    design: "zeitachse-tagebuch",
    group: "rooms/timeline",
    title: "Task “Tagebuch”: a double page with three frames, the entry that reaches the edge selected and asked on",
    render: showDiaryTask(`${SCAN_SPREAD}&diaryEntry=${DIARY_ENTRY_REACHING_EDGE.id}`),
  },
  {
    id: "timeline-diary-window-1024x576",
    group: "rooms/timeline",
    title: "Task “Tagebuch” in a narrow window: the scan pages in a row above the scan and its entries",
    render: showInNarrowWindow(showDiaryTask(`${SCAN_SPREAD}&diaryEntry=${DIARY_ENTRY_REACHING_EDGE.id}`)),
  },
  {
    id: "timeline-diary-right-side",
    design: "zeitachse-tagebuch-rechts",
    group: "rooms/timeline",
    title: "Task “Tagebuch”: the right page of a double page in full width, the rest scrolls",
    render: showAfterSteps(
      [{ click: RIGHT_SIDE_SELECTOR }],
      showDiaryTask(`${SCAN_SPREAD}&diaryEntry=${DIARY_ENTRY_REACHING_EDGE.id}`),
    ),
  },
  {
    id: "timeline-diary-page-numbering",
    design: "seitenzaehlung",
    group: "rooms/timeline",
    title: "Task “Tagebuch”: the sheet “Seitenzählung” of the PDF scan, open below its link",
    render: showAfterSteps(
      [{ click: PAGE_NUMBERING_LINK_SELECTOR }],
      showDiaryTask(`${SCAN_SPREAD}&diaryEntry=${DIARY_ENTRY_REACHING_EDGE.id}`),
    ),
  },
  {
    id: "timeline-diary-magnifier",
    design: "zeitachse-tagebuch-lupe",
    group: "rooms/timeline",
    title:
      "Task “Tagebuch”: the magnifier switched on, the lens under the pointer (none while the pointer is not over the page)",
    render: showAfterSteps(
      [
        { click: MAGNIFIER_BUTTON_SELECTOR },
        { pointAt: `main ${MAGNIFIED_AREA_SELECTOR}`, inlineFraction: POINTED_PAGE_FRACTION },
      ],
      showDiaryTask(`${SCAN_SPREAD}&diaryEntry=${DIARY_ENTRY_REACHING_EDGE.id}`),
    ),
  },
  {
    id: "timeline-diary-back-to-transcription",
    design: "zeitachse-tagebuch-zurueck",
    group: "rooms/timeline",
    title: "Task “Tagebuch” opened from typing up: “Du kommst vom Abtippen.” and the way back",
    render: showDiaryTask(`${SCAN_SPREAD}&diaryEntry=${DIARY_ENTRY_REACHING_EDGE.id}&returnTo=transcription`),
  },
  {
    id: "timeline-diary-extra-frame",
    group: "rooms/timeline",
    title:
      "Task “Tagebuch”: “Weiteren Rahmen ziehen” on, the next frame drawn belongs to T-02 · 1 (no design; Zuri, 20.12.2026)",
    render: showAfterSteps(
      [{ click: EXTRA_FRAME_LINK_SELECTOR }],
      showDiaryTask(`${SCAN_SPREAD}&diaryEntry=${FIRST_DIARY_ENTRY_ON_SCAN_SPREAD.id}`),
    ),
  },
  {
    id: "timeline-diary-context-diary-entry",
    group: "rooms/timeline",
    title: "Task “Tagebuch”: the card of a context entry with its title in place of the time fields",
    render: showDiaryTask(`${SCAN_SPREAD}&diaryEntry=${CONTEXT_DIARY_ENTRY_ON_SCAN_SPREAD.id}`),
  },
  {
    id: "timeline-diary-open-scan-page",
    group: "rooms/timeline",
    title: "Task “Tagebuch”: a scan page still open, without a frame; it can be marked as holding no diary entry",
    render: showDiaryTask(`${DIARY_TASK}?scan=${PDF_SCAN_ID}&scanPageIndex=3`),
  },
  {
    id: "timeline-diary-without-scan",
    group: "rooms/timeline",
    title: "Task “Tagebuch”: an entry without a scan, its time still missing",
    render: showDiaryTask(
      `${DIARY_TASK}?diaryEntry=${DIARY_ENTRY_WITHOUT_SCAN.id}`,
      DIARY_VIEW_WITH_DIARY_ENTRY_WITHOUT_SCAN,
    ),
  },
  {
    id: "timeline-diary-overlapping-entries",
    group: "rooms/timeline",
    title:
      "Track “Tagebuch” with entries noted minutes apart: their fades overlap, every label and noted-at line stays clear",
    render: showDiaryTask(`/session/${SESSION_ID}/timeline/clocks`, DIARY_VIEW_WITH_OVERLAPPING_DIARY_ENTRIES),
  },
];

/**
 * Shows the state with drawn pages in place of the diary scans: images and PDF pages (the gallery has neither the files
 * nor the worker of pdf.js). Also for other rooms' states that show a diary scan, such as the sidebar of a file.
 */
export function withScanPictures(render: () => ReactNode): () => ReactNode {
  return () => (
    <MediaAddressProvider value={() => PAGE_PICTURE_ADDRESS}>
      <PDFPagePainterProvider value={paintPagePicture}>{render()}</PDFPagePainterProvider>
    </MediaAddressProvider>
  );
}

/**
 * Paints a drawn page onto the canvas in place of a PDF page, a double page or a single one as the fixture says: the
 * gallery has neither the file nor the worker of pdf.js.
 */
async function paintPagePicture(
  canvas: HTMLCanvasElement,
  pdfPage: { scanPageIndex: number },
  widthPx: number,
  signal: AbortSignal,
): Promise<void> {
  const picture = new Image();
  picture.src = pdfPage.scanPageIndex < FIRST_SINGLE_PAGE_INDEX ? SCAN_SPREAD_PICTURE_ADDRESS : PAGE_PICTURE_ADDRESS;
  await picture.decode();
  signal.throwIfAborted();
  canvas.width = widthPx;
  canvas.height = Math.round((widthPx * picture.naturalHeight) / picture.naturalWidth);
  canvas.getContext("2d")?.drawImage(picture, 0, 0, canvas.width, canvas.height);
}

/** The task “Tagebuch” at an address, in a session with the given view. */
function showDiaryTask(at: string, sessionView: SessionView = DIARY_VIEW) {
  return withScanPictures(showApp(at, { getSession: async () => sessionView }));
}
