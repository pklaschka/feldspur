/**
 * States of the gallery for the room “Vorschau” (preview): the room as it opens and with the column “Kontext”, what
 * stands in the viewer's place (placeholder, error, the two messages), the sessions that show less (an original gone,
 * nothing uncertain, one device), and the note in the lead in each of its wordings. The main process's answers are the
 * real ones of `previewFixture.ts`; the page in the frame is the viewer itself. Listed by `states.tsx`.
 */
import type { SessionView, SourceView } from "../../shared/api.ts";
import type { Platform } from "../platform/index.ts";
import { PREVIEW_COMMANDS } from "../rooms/preview/index.ts";
import { showApp } from "./acting.tsx";
import { createFailure } from "./errors.tsx";
import { SESSION_ID } from "./fixtures.ts";
import { createSourceView, getSessionPlainDateTimeMs } from "./material-fixture.ts";
import { ONE_DEVICE_SESSION_PREVIEW, SESSION_PREVIEW_STAND_INS, UNDATED_SESSION_PREVIEW } from "./previewFixture.ts";
import {
  PREVIEW_VIEW,
  PREVIEW_VIEW_ALL_CERTAIN,
  PREVIEW_VIEW_WITH_MISSING_ORIGINALS,
  PREVIEW_VIEW_WITHOUT_EPISODES,
} from "./preview-view-fixture.ts";
import type { GalleryState } from "./states.tsx";

const ROOM = `/session/${SESSION_ID}/preview`;

/** The room “Vorschau” with a session's view and the answers of the main process that go with it. */
function showPreviewRoom(sessionView: SessionView, calls: Partial<Platform> = SESSION_PREVIEW_STAND_INS) {
  return showApp(ROOM, { getSession: async () => sessionView, ...calls });
}

/** How often the gallery looks whether the embedded viewer shows the preview, in ms. */
const LOOK_DURATION_MS = 20;

/** Runs “Kontext ein- oder ausblenden” like the application menu does, as soon as the embedded viewer is loaded. */
const runContextCommand: Platform["onMenuCommand"] = (runCommand) => {
  const timer = setInterval(() => {
    if (!document.querySelector("main iframe[data-loaded]")) return;
    clearInterval(timer);
    runCommand(PREVIEW_COMMANDS.toggleContext.id);
  }, LOOK_DURATION_MS);
  return () => clearInterval(timer);
};

/** A file whose place follows the unsynced clock of “Fotos Marktstand”, so it lies uncertain. */
const createUncertainSource = (given: Pick<SourceView, "id" | "label" | "kind" | "fileName">) =>
  createSourceView({
    ...given,
    deviceId: "camera",
    deviceLabel: "Fotos Marktstand",
    startPlainDateTimeMs: getSessionPlainDateTimeMs(10, 30),
    status: "check",
  });

const UNCERTAIN_PHOTO = createUncertainSource({ id: "f1", label: "F-001", kind: "photo", fileName: "IMG_0221.jpg" });
const UNCERTAIN_VIDEO = createUncertainSource({ id: "v1", label: "V-01", kind: "video", fileName: "C0001.MP4" });
const UNCERTAIN_AUDIO = createUncertainSource({ id: "a1", label: "A-01", kind: "audio", fileName: "ZOOM0001.WAV" });
/** A recording to decide on whose time is reference time already: no clock to sync, the time axis decides. */
const RECORDING_TO_DECIDE = createSourceView({
  id: "a1",
  label: "A-01",
  kind: "audio",
  fileName: "ZOOM0001.WAV",
  deviceId: "recorder",
  deviceLabel: "Rekorder",
  startPlainDateTimeMs: getSessionPlainDateTimeMs(10, 2),
  placementClock: "reference",
  status: "check",
});

/** The session of the designs with only these files uncertain; the others keep their certain place. */
const getViewWithUncertain = (uncertainSources: SourceView[]): SessionView => ({
  ...PREVIEW_VIEW_ALL_CERTAIN,
  sources: [
    ...uncertainSources,
    ...PREVIEW_VIEW_ALL_CERTAIN.sources.filter((source) => !uncertainSources.some(({ id }) => id === source.id)),
  ],
});

/** The states of the room “Vorschau”, in the order of the overview. */
export const PREVIEW_ROOM_STATES: GalleryState[] = [
  {
    id: "preview-room",
    design: "vorschau",
    group: "rooms/preview",
    title: "Room “Vorschau” as it opens: lead with nine uncertain photos, the embedded viewer below",
    render: showPreviewRoom(PREVIEW_VIEW),
  },
  {
    id: "preview-room-context",
    design: "vorschau-kontext",
    group: "rooms/preview",
    title: "Room “Vorschau” with the column “Kontext” open",
    render: showPreviewRoom(PREVIEW_VIEW, { ...SESSION_PREVIEW_STAND_INS, onMenuCommand: runContextCommand }),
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
