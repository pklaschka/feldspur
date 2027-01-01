/**
 * States of the gallery for a file of the room “Zeitachse” in the lightbox (“Groß ansehen” in its sidebar): a video in
 * the `VideoLightbox`, a photo or scan in the `FilePictureLightbox`. Listed by `timeline.tsx` among the room's
 * states.
 */
import type { SessionView, SourceView } from "../../../shared/api/index.ts";
import { MAGNIFIED_AREA_SELECTOR, showAfterSteps, showApp } from "../acting.tsx";
import { createFailure } from "../errors.tsx";
import { DIARY_VIEW, PDF_SCAN_ID, SESSION_ID, VIEW_WITH_PHOTO_STACK } from "../fixtures/index.ts";
import { withScanPictures } from "./timeline-diary.tsx";
import { VIEW_WITH_EVIDENCE } from "./timeline-inspector.tsx";
import { withPicturesAndPlayableRecordings, withUnreadableMedia } from "./timeline-media.tsx";
import type { GalleryState } from "../galleryState.ts";

/** The path of the room “Zeitachse” in the session of the gallery. */
const ROOM = `/session/${SESSION_ID}/timeline`;

/** The video that is in the lightbox. */
const VIDEO_ID = "v2";
/** The single photo that is in the lightbox. */
const PHOTO_ID = "f9";
/** The photo on top of a stack of two (`VIEW_WITH_PHOTO_STACK`). */
const STACKED_PHOTO_ID = "f2";

/** How many pages the long PDF scan has: more than the thumbnail pager holds. */
const LONG_PDF_PAGE_COUNT = 40;

/** The session of the diary with a PDF scan of 40 single pages. */
const VIEW_WITH_LONG_PDF: SessionView = {
  ...DIARY_VIEW,
  scanPages: [
    ...DIARY_VIEW.scanPages.filter((scanPage) => scanPage.sourceId !== PDF_SCAN_ID),
    ...Array.from({ length: LONG_PDF_PAGE_COUNT }, (_, scanPageIndex) => ({
      ...DIARY_VIEW.scanPages.find((scanPage) => scanPage.sourceId === PDF_SCAN_ID && !scanPage.isScanSpread)!,
      scanPageIndex,
      diaryEntryIds: [],
    })),
  ],
};

/** The session with a photo that has a description, long enough to be cut below the picture. */
const VIEW_WITH_DESCRIBED_PHOTO: SessionView = getViewWithChangedSource(PHOTO_ID, {
  imageDescription:
    "Stand der Händlerin am Brunnen, von der Straße aus gesehen. Vorn die Kisten mit Äpfeln und Birnen, dahinter die Waage und die Kasse; rechts im Bild wartet eine Kundin mit einem Korb, links steht der Wagen des Nachbarstands.",
});

/** The session with a photo whose original is not at its place. */
const VIEW_WITH_MISSING_PHOTO: SessionView = getViewWithChangedSource(PHOTO_ID, { file: "missing" });

/** The session with a video whose original is not at its place. */
const VIEW_WITH_MISSING_VIDEO: SessionView = getViewWithChangedSource(VIDEO_ID, { file: "missing" });

/** The session with a video whose file and device have long names. */
const VIEW_WITH_LONG_NAMES: SessionView = getViewWithChangedSource(VIDEO_ID, {
  fileName: "2026-09-14_Wochenmarkt_zweiter_Besuch_Kamera_Stativ_Gesamtaufnahme_Teil_2_final.MP4",
  deviceLabel: "Kamera auf dem Stativ am Brunnen, geliehen vom Institut",
});

/** The session with a stack of two photos; the one on top has a name too long for one line of its sidebar. */
const VIEW_WITH_LONG_NAMED_PHOTO_STACK: SessionView = {
  ...VIEW_WITH_PHOTO_STACK,
  sources: VIEW_WITH_PHOTO_STACK.sources.map((source) =>
    source.id === STACKED_PHOTO_ID ? { ...source, fileName: "PXL_20260912_103246390.MP.jpg" } : source,
  ),
};

/** Where the first transcript line of the video is in its seek bar, as a fraction of the recording. */
const POINTED_LINE_FRACTION = getFirstTranscriptLineFraction(VIDEO_ID);

/** Where the pointer is on a photo under the magnifier, as a fraction of the photo's width. */
const POINTED_PICTURE_FRACTION = 0.62;

/** “Groß ansehen” in the sidebar: the button before the dialog it opens (named without the UI's words). */
const ENLARGE_BUTTON_SELECTOR = "main aside button:has(~ dialog)";

/** The button in the top line of the lightbox that shows the file in the file manager, before the cross. */
const SHOW_IN_FOLDER_BUTTON_SELECTOR = "dialog[open] header button:nth-last-of-type(2)";

/** The choice “Ton hören von” below a video in the lightbox. */
const AUDIO_SOURCE_SELECT_SELECTOR = "dialog[open] select";

/** The recorder, whose recording runs at the same time as the video. */
const RECORDER_ID = "a1";

/** Where the playhead is put in the seek bar of the video once the recorder has ended, as a fraction of the recording. */
const PLAYHEAD_PAST_RECORDER_FRACTION = 0.75;

/** The session with the recorder's recording ending in the middle of the video. */
const VIEW_WITH_SHORT_RECORDER: SessionView = getViewWithChangedSource(RECORDER_ID, {
  endPlainDateTimeMs: getMiddlePlainDateTimeMs(VIDEO_ID),
});

/** A small picture in the thumbnail pager below a picture in the lightbox. */
const THUMBNAIL_PAGER_PAGE_SELECTOR = "dialog[open] nav li";

/** The states of a file in the lightbox. */
export const TIMELINE_FILE_LIGHTBOX_STATES: GalleryState[] = [
  {
    id: "timeline-file-lightbox",
    group: "rooms/timeline",
    title:
      "The selected video in the lightbox behind “Groß ansehen” in its sidebar (`ui/Lightbox`): “Tempo” rests, “Ton hören von” stands on “allen Aufnahmen”",
    render: withPicturesAndPlayableRecordings(
      showAfterSteps(
        [{ click: ENLARGE_BUTTON_SELECTOR }],
        showApp(`${ROOM}?source=${VIDEO_ID}`, { getSession: async () => VIEW_WITH_EVIDENCE }),
      ),
    ),
  },
  {
    id: "timeline-file-lightbox-video-pointed",
    group: "rooms/timeline",
    title:
      "A video in the lightbox with the pointer on the stroke of a transcript line in its seek bar: the mark above names time of day, point and how the line begins",
    render: withPicturesAndPlayableRecordings(
      showAfterSteps(
        [
          { click: ENLARGE_BUTTON_SELECTOR },
          { pointAt: 'dialog[open] [role="slider"]', inlineFraction: POINTED_LINE_FRACTION },
        ],
        showApp(`${ROOM}?source=${VIDEO_ID}`, { getSession: async () => VIEW_WITH_EVIDENCE }),
      ),
    ),
  },
  {
    id: "timeline-file-lightbox-video-sound-hint",
    group: "rooms/timeline",
    title:
      "A video in the lightbox with the hint of “Ton hören von”: one recording can be heard alone until the video is closed",
    render: withPicturesAndPlayableRecordings(
      showAfterSteps(
        [{ click: ENLARGE_BUTTON_SELECTOR }, { showPopover: `${AUDIO_SOURCE_SELECT_SELECTOR} + [popover]` }],
        showApp(`${ROOM}?source=${VIDEO_ID}`, { getSession: async () => VIEW_WITH_EVIDENCE }),
      ),
    ),
  },
  {
    id: "timeline-file-lightbox-video-only-audible-source-silent",
    group: "rooms/timeline",
    title:
      "A video in the lightbox with another recording chosen under “Ton hören von” that has ended where the playhead stands: a line below the choice says that nothing is heard",
    render: withPicturesAndPlayableRecordings(
      showAfterSteps(
        [
          { click: ENLARGE_BUTTON_SELECTOR },
          { press: 'dialog[open] [role="slider"]', atWidthFraction: PLAYHEAD_PAST_RECORDER_FRACTION },
          { type: RECORDER_ID, into: AUDIO_SOURCE_SELECT_SELECTOR },
        ],
        showApp(`${ROOM}?source=${VIDEO_ID}`, { getSession: async () => VIEW_WITH_SHORT_RECORDER }),
      ),
    ),
  },
  {
    id: "timeline-file-lightbox-magnifier",
    group: "rooms/timeline",
    title:
      "A photo in the lightbox behind “Groß ansehen” with “Lupe” switched on: the lens under the pointer (none while the pointer is not over the picture)",
    render: withPicturesAndPlayableRecordings(
      showAfterSteps(
        [
          { click: ENLARGE_BUTTON_SELECTOR },
          { click: "dialog[open] button[aria-pressed]" },
          { pointAt: `dialog[open] ${MAGNIFIED_AREA_SELECTOR}`, inlineFraction: POINTED_PICTURE_FRACTION },
        ],
        showApp(`${ROOM}?source=${PHOTO_ID}`, { getSession: async () => VIEW_WITH_EVIDENCE }),
      ),
    ),
  },
  {
    id: "timeline-file-lightbox-picture",
    group: "rooms/timeline",
    title:
      "A single photo in the lightbox: no thumbnail pager, its description left in the footer, cut after three lines",
    render: withPicturesAndPlayableRecordings(
      showAfterSteps(
        [{ click: ENLARGE_BUTTON_SELECTOR }],
        showApp(`${ROOM}?source=${PHOTO_ID}`, { getSession: async () => VIEW_WITH_DESCRIBED_PHOTO }),
      ),
    ),
  },
  {
    id: "timeline-file-lightbox-picture-missing",
    group: "rooms/timeline",
    title:
      "A photo in the lightbox whose original is missing: the stage says so, with “Originale suchen…” and “Erneut laden”",
    render: withUnreadableMedia(
      showAfterSteps(
        [{ click: ENLARGE_BUTTON_SELECTOR }],
        showApp(`${ROOM}?source=${PHOTO_ID}`, { getSession: async () => VIEW_WITH_MISSING_PHOTO }),
      ),
    ),
  },
  {
    id: "timeline-file-lightbox-folder-not-found",
    group: "rooms/timeline",
    title:
      "A photo in the lightbox whose original is gone when someone wants to see it in the file manager: a note above the stage says where it was and what helps",
    render: withPicturesAndPlayableRecordings(
      showAfterSteps(
        [{ click: ENLARGE_BUTTON_SELECTOR }, { click: SHOW_IN_FOLDER_BUTTON_SELECTOR }],
        showApp(`${ROOM}?source=${PHOTO_ID}`, {
          getSession: async () => VIEW_WITH_EVIDENCE,
          showSourceInFolder: () =>
            Promise.reject(
              createFailure("main/file-manager.originalNotFound", "expected", {
                label: "F-009",
                path: "/Volumes/Feld/2026-09-14/IMG_0229.jpg",
              }),
            ),
        }),
      ),
    ),
  },
  {
    id: "timeline-file-lightbox-pages",
    group: "rooms/timeline",
    title:
      "Page 17 of a PDF scan of 40 pages in the lightbox: the thumbnail pager holds the pages around it and fades at both ends",
    render: withScanPictures(
      showAfterSteps(
        [
          { click: ENLARGE_BUTTON_SELECTOR },
          // The thumbnail pager moves on with every page shown: its last page twice, then the next but one.
          { click: `${THUMBNAIL_PAGER_PAGE_SELECTOR}:last-child button` },
          { click: `${THUMBNAIL_PAGER_PAGE_SELECTOR}:last-child button` },
          { click: `${THUMBNAIL_PAGER_PAGE_SELECTOR}:nth-child(7) button` },
        ],
        showApp(`${ROOM}?source=${PDF_SCAN_ID}`, { getSession: async () => VIEW_WITH_LONG_PDF }),
      ),
    ),
  },
  {
    id: "timeline-file-preview-photo-stack",
    group: "rooms/timeline",
    title:
      "Sidebar of a photo with another stacked below it and a long file name: the name breaks behind a separator and keeps its ending whole; the picture says how many photos the stack holds",
    render: withScanPictures(
      showApp(`${ROOM}?source=${STACKED_PHOTO_ID}`, { getSession: async () => VIEW_WITH_LONG_NAMED_PHOTO_STACK }),
    ),
  },
  {
    id: "timeline-file-preview-video-missing",
    group: "rooms/timeline",
    title:
      "Sidebar of a video whose original is missing: the place of its picture says that it cannot be shown, as for a photo; “Groß ansehen” stays",
    render: withUnreadableMedia(
      showApp(`${ROOM}?source=${VIDEO_ID}`, { getSession: async () => VIEW_WITH_MISSING_VIDEO }),
    ),
  },
  {
    id: "timeline-file-lightbox-unplayable",
    group: "rooms/timeline",
    title:
      "A video in the lightbox that the app cannot play: the stage says so with “Erneut laden”, seek bar and buttons are gone",
    render: withUnreadableMedia(
      showAfterSteps(
        [{ click: ENLARGE_BUTTON_SELECTOR }],
        showApp(`${ROOM}?source=${VIDEO_ID}`, { getSession: async () => VIEW_WITH_EVIDENCE }),
      ),
    ),
  },
  {
    id: "timeline-file-lightbox-video-missing",
    group: "rooms/timeline",
    title:
      "A video in the lightbox whose original is missing: the stage says why, with “Originale suchen…” and “Erneut laden”",
    render: withUnreadableMedia(
      showAfterSteps(
        [{ click: ENLARGE_BUTTON_SELECTOR }],
        showApp(`${ROOM}?source=${VIDEO_ID}`, { getSession: async () => VIEW_WITH_MISSING_VIDEO }),
      ),
    ),
  },
  {
    id: "timeline-file-lightbox-long-names",
    group: "rooms/timeline",
    title:
      "A video with a long file name and a long device name in the lightbox: the facts give way first, nothing overflows",
    render: withPicturesAndPlayableRecordings(
      showAfterSteps(
        [{ click: ENLARGE_BUTTON_SELECTOR }],
        showApp(`${ROOM}?source=${VIDEO_ID}`, { getSession: async () => VIEW_WITH_LONG_NAMES }),
      ),
    ),
  },
];

/** The session of the sidebar with one file changed. */
function getViewWithChangedSource(sourceId: string, changes: Partial<SourceView>): SessionView {
  return {
    ...VIEW_WITH_EVIDENCE,
    sources: VIEW_WITH_EVIDENCE.sources.map((source) => (source.id === sourceId ? { ...source, ...changes } : source)),
  };
}

/** Where the first transcript line of a recording is, as a fraction of the recording's length on the time axis. */
function getFirstTranscriptLineFraction(sourceId: string): number {
  const source = VIEW_WITH_EVIDENCE.sources.find((otherSource) => otherSource.id === sourceId)!;
  const transcriptLine = VIEW_WITH_EVIDENCE.transcriptLines.find((otherLine) => otherLine.sourceId === sourceId)!;
  return transcriptLine.atMediaMs / (source.endPlainDateTimeMs! - source.startPlainDateTimeMs!);
}

/** The moment in the middle of a recording on the time axis. */
function getMiddlePlainDateTimeMs(sourceId: string): number {
  const source = VIEW_WITH_EVIDENCE.sources.find((otherSource) => otherSource.id === sourceId)!;
  return (source.startPlainDateTimeMs! + source.endPlainDateTimeMs!) / 2;
}
