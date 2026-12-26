/**
 * States of the gallery for the room “Vorschau” (preview): the room as it opens and with the column “Kontext”, what
 * stands in the viewer's place (placeholder, error, the two messages), the sessions that show less (an original gone,
 * nothing uncertain, one device), and the note in the lead in each of its wordings. The main process's answers are the
 * real ones of `preview-fixture.ts`; the page in the frame is the viewer itself. Listed by `states.tsx`.
 */
import type { ReactNode } from "react";
import type { SessionView, SourceView } from "../../shared/api.ts";
import { MediaAddressProvider, PDFPagePainterProvider, type Platform } from "../platform/index.ts";
import { PREVIEW_COMMANDS } from "../rooms/preview/index.ts";
import { showApp } from "./acting.tsx";
import { createFailure } from "./errors.tsx";
import { SESSION_ID } from "./fixtures.ts";
import { createSourceView, getSessionPlainDateTimeMs } from "./material-fixture.ts";
import { createManyLinesSessionPreview } from "./preview-many-lines.ts";
import {
  ONE_DEVICE_SESSION_PREVIEW,
  PARALLEL_VIDEOS_SESSION_PREVIEW,
  SESSION_PREVIEW,
  SESSION_PREVIEW_STAND_INS,
  UNDATED_SESSION_PREVIEW,
} from "./preview-fixture.ts";
import {
  PREVIEW_VIEW,
  PREVIEW_VIEW_ALL_CERTAIN,
  PREVIEW_VIEW_WITH_MISSING_ORIGINALS,
  PREVIEW_VIEW_WITHOUT_EPISODES,
} from "./preview-view-fixture.ts";
import type { GalleryState } from "./states.tsx";
// A `data:` address, as the frame's media elements are loaded with CORS and a file of the gallery has no origin.
import STILL_VIDEO_ADDRESS from "./recording-still.webm?inline";
// `picture.svg` as pixels: the room decodes every photo as a bitmap, which Chromium does not do with an SVG.
import PICTURE_ADDRESS from "./picture.webp?inline";
import { getSilentRecordingAddress } from "./timeline-media.tsx";

const ROOM = `/session/${SESSION_ID}/preview`;

/** The kind of each recording of the session of the designs, by its id: the embedded viewer plays them. */
const RECORDING_KIND_BY_ID = new Map(
  PREVIEW_VIEW.sources
    .filter((source) => source.sourceKind === "audio" || source.sourceKind === "video")
    .map(({ id, sourceKind }) => [id, sourceKind]),
);

/** An address at which there is no picture: the photos and scans then cannot be drawn. */
const UNREADABLE_PICTURE_ADDRESS = "data:image/jpeg;base64,AAAA";

/** A drawn diary page, in place of every page of a PDF scan. */
const DIARY_PAGE_PICTURE_ADDRESS = new URL("./diary-page.svg", import.meta.url).href;

/** The room at the moment the designs show: 10:41:07, which is 0:44:07 of the montage. */
const ROOM_AT_DESIGN_TIME = `${ROOM}?plainDateTimeMs=${getSessionPlainDateTimeMs(10, 41, 7)}`;

/** How many transcript lines the state “very many lines” adds to the session of the designs. */
const MANY_LINES_COUNT = 3000;

/** How often the gallery looks whether the embedded viewer shows the preview, in ms. */
const LOOK_DURATION_MS = 20;

/** The frames in which the column was opened: the app may subscribe anew meanwhile, and a second run would close it. */
const framesWithContextOpened = new WeakSet<HTMLIFrameElement>();

const UNCERTAIN_PHOTO = createUncertainSource({
  id: "f1",
  label: "F-001",
  sourceKind: "photo",
  fileName: "IMG_0221.jpg",
});
const UNCERTAIN_VIDEO = createUncertainSource({ id: "v1", label: "V-01", sourceKind: "video", fileName: "C0001.MP4" });
const UNCERTAIN_AUDIO = createUncertainSource({
  id: "a1",
  label: "A-01",
  sourceKind: "audio",
  fileName: "ZOOM0001.WAV",
});
/** A recording to decide on whose time is reference time already: no clock to sync, the time axis decides. */
const RECORDING_TO_DECIDE = createSourceView({
  id: "a1",
  label: "A-01",
  sourceKind: "audio",
  fileName: "ZOOM0001.WAV",
  deviceId: "recorder",
  deviceLabel: "Rekorder",
  startPlainDateTimeMs: getSessionPlainDateTimeMs(10, 2),
  placementClock: "reference",
  placementStatus: "check",
});

/** The preview with very many lines, made when the state is first shown. */
let manyLinesSessionPreview: Promise<typeof SESSION_PREVIEW> | null = null;

/** The states of the room “Vorschau”, in the order of the overview. */
export const PREVIEW_ROOM_STATES: GalleryState[] = [
  {
    id: "preview-room",
    design: "vorschau",
    group: "rooms/preview",
    title: "Room “Vorschau” as it opens: lead with nine uncertain photos, the embedded viewer below",
    render: showPreviewRoom(PREVIEW_VIEW, SESSION_PREVIEW_STAND_INS, ROOM_AT_DESIGN_TIME),
  },
  {
    id: "preview-room-context",
    design: "vorschau-kontext",
    group: "rooms/preview",
    title: "Room “Vorschau” with the column “Kontext” open",
    render: showPreviewRoom(
      PREVIEW_VIEW,
      { ...SESSION_PREVIEW_STAND_INS, onMenuCommand: runContextCommand },
      ROOM_AT_DESIGN_TIME,
    ),
  },
  {
    id: "preview-loading",
    group: "rooms/preview",
    title: "Preview is being built: placeholder in the viewer's place",
    render: showPreviewRoom(PREVIEW_VIEW, { getSessionPreview: () => new Promise(() => {}) }),
  },
  {
    id: "preview-error",
    group: "rooms/preview",
    title: "Preview cannot be built: message with “Erneut versuchen”",
    render: showPreviewRoom(PREVIEW_VIEW, {
      getSessionPreview: () => Promise.reject(createFailure("main/state.cannotOpen", "outside")),
    }),
  },
  {
    id: "preview-rebuild-failed",
    group: "rooms/preview",
    title: "Preview could not be built anew: note above the viewer, which still shows the previous state",
    render: showPreviewRoom(PREVIEW_VIEW_ALL_CERTAIN, createFailingRebuildStandIns()),
  },
  {
    id: "preview-two-videos",
    group: "rooms/preview",
    title: "Two videos at the same time, side by side with their tags; the session runs past midnight",
    render: showParallelVideosRoom(23, 45),
  },
  {
    id: "preview-five-videos",
    group: "rooms/preview",
    title: "Five videos at the same time: four cells, and a tag that names the fifth",
    render: showParallelVideosRoom(23, 55),
  },
  {
    id: "preview-episodes-provisional",
    group: "rooms/preview",
    title: "Lead: no sound track is analysed yet, so the episodes are provisional",
    render: showPreviewRoom({ ...PREVIEW_VIEW, episodes: null, analyzedCount: 0 }),
  },
  {
    id: "preview-no-material",
    group: "rooms/preview",
    title: "Session without files: “Noch nichts zu sehen.”",
    render: showPreviewRoom(
      { ...PREVIEW_VIEW_WITHOUT_EPISODES, sources: [] },
      { getSessionPreview: async () => UNDATED_SESSION_PREVIEW },
    ),
  },
  {
    id: "preview-nothing-timed",
    group: "rooms/preview",
    title: "No file has a time of day: “Noch liegt nichts auf der Zeitachse.”",
    render: showPreviewRoom(PREVIEW_VIEW_WITHOUT_EPISODES, { getSessionPreview: async () => UNDATED_SESSION_PREVIEW }),
  },
  {
    id: "preview-original-missing",
    group: "rooms/preview",
    title: "The originals of two recordings are gone from their place",
    render: showPreviewRoom(PREVIEW_VIEW_WITH_MISSING_ORIGINALS),
  },
  {
    id: "preview-picture-unreadable",
    group: "rooms/preview",
    title: "Photos and scans cannot be drawn: a note stands in the place of each picture",
    render: showPreviewRoom(
      PREVIEW_VIEW,
      { ...SESSION_PREVIEW_STAND_INS, logImageRefJPEGFailure: async () => {} },
      ROOM_AT_DESIGN_TIME,
      getAddressWithUnreadablePictures,
    ),
  },
  {
    id: "preview-all-certain",
    group: "rooms/preview",
    title: "Every file lies certain: lead without a note",
    render: showPreviewRoom(PREVIEW_VIEW_ALL_CERTAIN),
  },
  {
    id: "preview-one-device",
    group: "rooms/preview",
    title: "One recorder, nothing uncertain, no context, no episodes: the switch is locked",
    render: showPreviewRoom(PREVIEW_VIEW_WITHOUT_EPISODES, {
      getSessionPreview: async () => ONE_DEVICE_SESSION_PREVIEW,
    }),
  },
  {
    id: "preview-many-lines",
    group: "rooms/preview",
    title: "Very many lines: three thousand transcript lines more in one recording",
    render: showPreviewRoom(PREVIEW_VIEW, { getSessionPreview: getManyLinesSessionPreview }, ROOM_AT_DESIGN_TIME),
  },
  {
    id: "preview-lead-one-photo",
    group: "rooms/preview",
    title: "Lead: one photo lies uncertain",
    render: showPreviewRoom(getViewWithUncertain([UNCERTAIN_PHOTO])),
  },
  {
    id: "preview-lead-recordings",
    group: "rooms/preview",
    title: "Lead: two recordings lie uncertain",
    render: showPreviewRoom(getViewWithUncertain([UNCERTAIN_VIDEO, UNCERTAIN_AUDIO])),
  },
  {
    id: "preview-lead-files",
    group: "rooms/preview",
    title: "Lead: a photo and a recording lie uncertain",
    render: showPreviewRoom(getViewWithUncertain([UNCERTAIN_PHOTO, UNCERTAIN_VIDEO])),
  },
  {
    id: "preview-lead-decide",
    group: "rooms/preview",
    title: "Lead: a recording is uncertain though its clock is synced: “Auf der Zeitachse prüfen”",
    render: showPreviewRoom(getViewWithUncertain([RECORDING_TO_DECIDE])),
  },
];

/** As `getAddress`, but no photo or scan can be read. */
function getAddressWithUnreadablePictures(sourceId: string) {
  return RECORDING_KIND_BY_ID.has(sourceId) ? getAddress(sourceId) : UNREADABLE_PICTURE_ADDRESS;
}

/**
 * Something playable in place of every recording: a still picture of 40 minutes as each video
 * (`recording-still.webm`, the scene of the gallery's picture, 9 kB), silence as each audio recording; the gallery's
 * picture in place of every photo and scan.
 */
function getAddress(sourceId: string): string {
  const recordingKind = RECORDING_KIND_BY_ID.get(sourceId);
  if (recordingKind === "video") return STILL_VIDEO_ADDRESS;
  return recordingKind === "audio" ? getSilentRecordingAddress() : PICTURE_ADDRESS;
}

function getManyLinesSessionPreview() {
  return (manyLinesSessionPreview ??= Promise.resolve(
    createManyLinesSessionPreview(SESSION_PREVIEW, MANY_LINES_COUNT),
  ));
}

/**
 * Runs “Kontext ein- oder ausblenden” like the application menu does, as soon as the embedded viewer is loaded. The
 * viewer then puts the focus on the column's “✕”, as after the key, a moment later; the state shows the column as the
 * design does, so the gallery waits for that focus and takes it off again (without a click before it, it would draw
 * its ring).
 */
function runContextCommand(runCommand: (id: string) => void): () => void {
  const timer = setInterval(() => {
    const frame = document.querySelector<HTMLIFrameElement>("main iframe[data-loaded]");
    if (!frame) return;
    if (!framesWithContextOpened.has(frame)) runCommand(PREVIEW_COMMANDS.toggleContext.id);
    framesWithContextOpened.add(frame);
    const focusedElement = frame.contentDocument?.querySelector<HTMLElement>(":focus");
    if (!focusedElement) return;
    focusedElement.blur();
    clearInterval(timer);
  }, LOOK_DURATION_MS);
  return () => clearInterval(timer);
}

/**
 * The answers of a main process that can build the preview once in real time, and then no more. The preview is asked
 * for again when “Zwischenzeiten überspringen” goes on and off: `onMenuCommand` does that as soon as the viewer is
 * loaded.
 */
function createFailingRebuildStandIns(): Pick<Platform, "getSessionPreview" | "onMenuCommand"> {
  let realtimeAnswerCount = 0;
  return {
    getSessionPreview: async (sessionId, montageMode) => {
      if (montageMode === "realtime" && ++realtimeAnswerCount > 1)
        throw createFailure("main/state.cannotOpen", "outside");
      return SESSION_PREVIEW_STAND_INS.getSessionPreview(sessionId, montageMode);
    },
    onMenuCommand: (runCommand) => {
      let isSkippingGaps = false;
      const timer = setInterval(() => {
        if (!document.querySelector("main iframe[data-loaded]")) return;
        const gapSwitch = document.querySelector<HTMLInputElement>('main input[role="switch"]');
        if (gapSwitch?.checked !== isSkippingGaps) return;
        runCommand(PREVIEW_COMMANDS.switchMontageMode.id);
        if (isSkippingGaps) clearInterval(timer);
        isSkippingGaps = true;
      }, LOOK_DURATION_MS);
      return () => clearInterval(timer);
    },
  };
}

/** The room with videos at the same time, opened at this time of day. */
function showParallelVideosRoom(hours: number, minutes: number) {
  return showPreviewRoom(
    { ...PREVIEW_VIEW_WITHOUT_EPISODES },
    { getSessionPreview: async () => PARALLEL_VIDEOS_SESSION_PREVIEW },
    `${ROOM}?plainDateTimeMs=${getSessionPlainDateTimeMs(hours, minutes)}`,
  );
}

/**
 * The room “Vorschau” with a session's view and the answers of the main process that go with it.
 *
 * @param address Where the room opens; the designs stand at 10:41:07 (`ROOM_AT_DESIGN_TIME`).
 * @param getMediaAddress Where each original is found; by default something playable or a picture for every one.
 */
function showPreviewRoom(
  sessionView: SessionView,
  calls: Partial<Platform> = SESSION_PREVIEW_STAND_INS,
  address = ROOM,
  getMediaAddress = getAddress,
): () => ReactNode {
  const render = showApp(address, { getSession: async () => sessionView, ...calls });
  return () => (
    <MediaAddressProvider value={getMediaAddress}>
      <PDFPagePainterProvider value={paintDiaryPagePicture}>{render()}</PDFPagePainterProvider>
    </MediaAddressProvider>
  );
}

/** Paints the drawn diary page in place of a PDF page: the gallery has neither the file nor the worker of pdf.js. */
async function paintDiaryPagePicture(
  canvas: HTMLCanvasElement,
  _pdfPage: object,
  widthPx: number,
  signal: AbortSignal,
): Promise<void> {
  const picture = new Image();
  picture.src = DIARY_PAGE_PICTURE_ADDRESS;
  await picture.decode();
  signal.throwIfAborted();
  canvas.width = widthPx;
  canvas.height = Math.round((widthPx * picture.naturalHeight) / picture.naturalWidth);
  canvas.getContext("2d")?.drawImage(picture, 0, 0, canvas.width, canvas.height);
}

/** A file whose place follows the unsynced clock of “Fotos Marktstand”, so it lies uncertain. */
function createUncertainSource(given: Pick<SourceView, "id" | "label" | "sourceKind" | "fileName">) {
  return createSourceView({
    ...given,
    deviceId: "camera",
    deviceLabel: "Fotos Marktstand",
    startPlainDateTimeMs: getSessionPlainDateTimeMs(10, 30),
    placementStatus: "check",
  });
}

/** The session of the designs with only these files uncertain; the others keep their certain place. */
function getViewWithUncertain(uncertainSources: SourceView[]): SessionView {
  return {
    ...PREVIEW_VIEW_ALL_CERTAIN,
    sources: [
      ...uncertainSources,
      ...PREVIEW_VIEW_ALL_CERTAIN.sources.filter((source) => !uncertainSources.some(({ id }) => id === source.id)),
    ],
  };
}
