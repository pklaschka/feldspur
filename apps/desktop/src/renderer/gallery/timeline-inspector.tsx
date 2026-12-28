/**
 * States of the gallery for the sidebar of a file in the room “Zeitachse” (`FileInspector`). Listed by `timeline.tsx`
 * among the room's states.
 */
import { toMilliseconds } from "@feldspur/core/time";
import type { EvidenceView, SessionView, SourceView } from "../../shared/api.ts";
import type { Platform } from "../platform/index.ts";
import { showAfterSteps, showApp } from "./acting.tsx";
import { createFailure } from "./errors.tsx";
import { SESSION_ID, SESSION_VIEW } from "./fixtures.ts";
import type { GalleryState } from "./states.tsx";
import { withScanPictures } from "./timeline-diary.tsx";
import { withPicturesAndPlayableRecordings } from "./timeline-media.tsx";

const ROOM = `/session/${SESSION_ID}/timeline`;

/** The row of the phone in the table of clocks, whose suggestion waits. */
const PHONE_ROW_SELECTOR = "main tbody tr:nth-child(3)";

/** The sidebar, for the steps that act in it: the room's only sidebar (named without the UI's words). */
const INSPECTOR_SELECTOR = "main aside";

/** The session with a video whose place rests on its metadata, with an announced time switched off beside it. */
export const VIEW_WITH_EVIDENCE: SessionView = {
  ...SESSION_VIEW,
  sources: SESSION_VIEW.sources.map((source) =>
    source.id === "v2"
      ? {
          ...source,
          placementBasisKind: "metadata",
          uncertaintyMs: 1000,
          volume: {
            volumeSetting: { volumeMode: "auto", volumeManualGainDb: 0, isVolumeCompressed: false },
            volumeLevelDb: -27.5,
            isVolumeLevelMeasured: true,
            appliedGainDb: 4.5,
          },
          evidence: [
            createEvidence(source, { id: "ev-v2-metadata", evidenceKind: "metadata", chosen: true, enabled: true }),
            createEvidence(source, { id: "ev-v2-spoken", evidenceKind: "spoken", chosen: false, enabled: false }),
          ],
        }
      : source,
  ),
};

/** How long before the time that holds the first, mistaken time of `VIEW_WITH_ENTERED_TIMES` lies. */
const MISTAKEN_TIME_DISTANCE_MS = toMilliseconds({ minutes: 12 });

/**
 * The same session, with two times entered by hand for its second video: the later one holds, the mistaken one from
 * before contradicts it.
 */
export const VIEW_WITH_ENTERED_TIMES: SessionView = {
  ...VIEW_WITH_EVIDENCE,
  sources: VIEW_WITH_EVIDENCE.sources.map((source) => {
    if (source.id !== "v2") return source;
    const mistakenTime = createEvidence(source, {
      id: "ev-v2-manual-first",
      evidenceKind: "manual",
      chosen: false,
      enabled: true,
    });
    const mistakenPlainDateTimeMs = source.startPlainDateTimeMs! - MISTAKEN_TIME_DISTANCE_MS;
    return {
      ...source,
      placementBasisKind: "manual",
      placementStatus: "check",
      uncertaintyMs: mistakenTime.uncertaintyMs,
      evidence: [
        createEvidence(source, { id: "ev-v2-manual-last", evidenceKind: "manual", chosen: true, enabled: true }),
        createEvidence(source, { id: "ev-v2-metadata", evidenceKind: "metadata", chosen: false, enabled: true }),
        {
          ...mistakenTime,
          compare: {
            ...mistakenTime.compare!,
            startPlainDateTimeMs: mistakenPlainDateTimeMs,
            evidencePlainDateTimeMs: mistakenPlainDateTimeMs,
            differenceMs: -MISTAKEN_TIME_DISTANCE_MS,
            verdict: "conflict",
          },
        },
      ],
    };
  }),
};

/** The same session before the audio analysis: the volume level of its second video is not measured yet. */
const VIEW_WITH_UNMEASURED_VOLUME: SessionView = {
  ...VIEW_WITH_EVIDENCE,
  sources: VIEW_WITH_EVIDENCE.sources.map((source) =>
    source.id === "v2" && source.volume
      ? { ...source, volume: { ...source.volume, volumeLevelDb: null, isVolumeLevelMeasured: false, appliedGainDb: 0 } }
      : source,
  ),
};

/** The same session, its second video running longer than an hour (1:19:04): the sidebar names its length in hours. */
export const VIEW_WITH_LONG_RECORDING: SessionView = {
  ...VIEW_WITH_EVIDENCE,
  sources: VIEW_WITH_EVIDENCE.sources.map((source) =>
    source.id === "v2" ? { ...source, durationMs: 4_744_000 } : source,
  ),
};

/** “Groß ansehen” in the sidebar: the button before the dialog it opens (named without the UI's words). */
const ENLARGE_BUTTON_SELECTOR = "main aside button:has(~ dialog)";

/** The states of the sidebar. */
export const TIMELINE_INSPECTOR_STATES: GalleryState[] = [
  {
    id: "timeline-file-inspector",
    design: "zeitachse-datei",
    group: "rooms/timeline",
    title:
      "Time axis with the sidebar of the selected video: where it lies, why, and its time evidence; beside it the narrow table of clocks with only marks and each row's main button",
    render: withPicturesAndPlayableRecordings(
      showApp(`${ROOM}?source=v2`, { getSession: async () => VIEW_WITH_EVIDENCE }),
    ),
  },
  {
    id: "timeline-file-lightbox",
    group: "rooms/timeline",
    title: "The selected video shown large behind “Groß ansehen” in its sidebar (`ui/Lightbox`)",
    render: withPicturesAndPlayableRecordings(
      showAfterSteps(
        [{ click: ENLARGE_BUTTON_SELECTOR }],
        showApp(`${ROOM}?source=v2`, { getSession: async () => VIEW_WITH_EVIDENCE }),
      ),
    ),
  },
  {
    id: "timeline-file-lightbox-magnifier",
    group: "rooms/timeline",
    title: "A photo shown large behind “Groß ansehen” with “Lupe” switched on: the lens rests in the middle",
    render: withPicturesAndPlayableRecordings(
      showAfterSteps(
        [{ click: ENLARGE_BUTTON_SELECTOR }, { click: "dialog[open] button[aria-pressed]" }],
        showApp(`${ROOM}?source=f9`, { getSession: async () => VIEW_WITH_EVIDENCE }),
      ),
    ),
  },
  {
    id: "timeline-file-inspector-clock-menu",
    group: "rooms/timeline",
    title:
      "Narrow table of clocks beside the sidebar with the menu of the phone open: it offers what the row's hidden buttons do",
    render: withPicturesAndPlayableRecordings(
      showAfterSteps(
        [{ click: `${PHONE_ROW_SELECTOR} button[aria-haspopup="menu"]` }],
        showApp(`${ROOM}?source=v2`, { getSession: async () => VIEW_WITH_EVIDENCE }),
      ),
    ),
  },
  {
    id: "timeline-file-inspector-context",
    group: "rooms/timeline",
    title:
      "Sidebar of a diary kept as context: it belongs to the whole day instead of having a place; the picture is the first scan page of the PDF",
    render: withScanPictures(
      withPicturesAndPlayableRecordings(showApp(`${ROOM}?source=t2`, { getSession: async () => SESSION_VIEW })),
    ),
  },
  {
    id: "timeline-file-inspector-upright-photo",
    group: "rooms/timeline",
    title: "Sidebar of a photo taken upright: the whole picture shows, with room left and right of it",
    render: withScanPictures(showApp(`${ROOM}?source=f9`, { getSession: async () => SESSION_VIEW })),
  },
  {
    id: "timeline-file-inspector-long-recording",
    group: "rooms/timeline",
    title: "Sidebar of a video longer than an hour: its length in hours (“1:19:04 Std.”)",
    render: withPicturesAndPlayableRecordings(
      showApp(`${ROOM}?source=v2`, { getSession: async () => VIEW_WITH_LONG_RECORDING }),
    ),
  },
  {
    id: "timeline-file-time-entry",
    group: "rooms/timeline",
    title: "Sidebar of a video with the form for a time of day that is said or shown at the point under the playhead",
    render: withPicturesAndPlayableRecordings(
      showAfterSteps(
        [
          { click: `${INSPECTOR_SELECTOR} div:has(> ul) + button` },
          { type: "10:35:20", into: `${INSPECTOR_SELECTOR} form input[inputmode="numeric"]` },
        ],
        showApp(`${ROOM}?source=v2`, { getSession: async () => VIEW_WITH_EVIDENCE }),
      ),
    ),
  },
  {
    id: "timeline-file-entered-times",
    group: "rooms/timeline",
    title: "Sidebar of a video with two times entered by hand, each with a button that deletes it",
    render: withPicturesAndPlayableRecordings(
      showApp(`${ROOM}?source=v2`, { getSession: async () => VIEW_WITH_ENTERED_TIMES }),
    ),
  },
  {
    id: "timeline-file-volume",
    group: "rooms/timeline",
    title: "Sidebar of a video with “Lautstärke im Montagevideo” unfolded",
    render: withPicturesAndPlayableRecordings(
      showAfterSteps(
        [{ click: `${INSPECTOR_SELECTOR} details:first-of-type summary` }],
        showApp(`${ROOM}?source=v2`, { getSession: async () => VIEW_WITH_EVIDENCE }),
      ),
    ),
  },
  {
    id: "timeline-file-volume-unmeasured",
    group: "rooms/timeline",
    title: "Sidebar of a video whose volume level is not measured yet: “Pegel messen” under the sentence",
    render: withPicturesAndPlayableRecordings(
      showAfterSteps(
        [{ click: `${INSPECTOR_SELECTOR} details:first-of-type summary` }],
        showApp(`${ROOM}?source=v2`, { getSession: async () => VIEW_WITH_UNMEASURED_VOLUME }),
      ),
    ),
  },
  {
    id: "timeline-file-volume-measuring",
    group: "rooms/timeline",
    title: "Sidebar of a video while its volume level is being measured: the button rests and says so",
    render: withPicturesAndPlayableRecordings(
      showAfterSteps(
        [
          { click: `${INSPECTOR_SELECTOR} details:first-of-type summary` },
          { click: `${INSPECTOR_SELECTOR} details:first-of-type p + div button` },
        ],
        showApp(`${ROOM}?source=v2`, {
          getSession: async () => VIEW_WITH_UNMEASURED_VOLUME,
          // Never answers: the state shows the measurement under way.
          measureVolumeLevel: () => new Promise(() => {}),
        }),
      ),
    ),
  },
  {
    id: "timeline-file-volume-measuring-all",
    group: "rooms/timeline",
    title: "Sidebar of a video while “Alle Dateien messen” runs: a bar and the file in hand below the buttons",
    render: withPicturesAndPlayableRecordings(
      showAfterSteps(
        [
          { click: `${INSPECTOR_SELECTOR} details:first-of-type summary` },
          { click: `${INSPECTOR_SELECTOR} details:first-of-type p + div button:last-child` },
        ],
        showMeasuringAll(VIEW_WITH_UNMEASURED_VOLUME, `${ROOM}?source=v2`),
      ),
    ),
  },
  {
    id: "timeline-file-volume-measure-failed",
    group: "rooms/timeline",
    title: "Sidebar of a video whose volume level could not be measured: the reason under “Pegel messen”",
    render: withPicturesAndPlayableRecordings(
      showAfterSteps(
        [
          { click: `${INSPECTOR_SELECTOR} details:first-of-type summary` },
          { click: `${INSPECTOR_SELECTOR} details:first-of-type p + div button` },
        ],
        showApp(`${ROOM}?source=v2`, {
          getSession: async () => VIEW_WITH_UNMEASURED_VOLUME,
          measureVolumeLevel: async () => {
            throw createFailure("media/process.toolFailed", "outside", { tool: "ffmpeg" });
          },
        }),
      ),
    ),
  },
];

/**
 * The app while “Alle Dateien messen” runs and never ends: once it is asked, the main process says it is at the second
 * of three files.
 */
export function showMeasuringAll(sessionView: SessionView, at: string) {
  let tellProgress: Parameters<Platform["onVolumeLevelsMeasurement"]>[0] = () => {};
  return showApp(at, {
    getSession: async () => sessionView,
    onVolumeLevelsMeasurement: (listener) => {
      tellProgress = listener;
      return () => {};
    },
    measureVolumeLevels: () => {
      setTimeout(() =>
        tellProgress({ sessionId: SESSION_ID, done: 1, total: 3, fileName: "2026-09-14_zoom-h5_marktstand.wav" }),
      );
      return new Promise(() => {});
    },
  });
}

/** A piece of evidence of the tripod camera's second video as the view lists it. */
function createEvidence(
  source: SourceView,
  given: Pick<EvidenceView, "id" | "evidenceKind" | "chosen" | "enabled">,
): EvidenceView {
  const startPlainDateTimeMs = source.startPlainDateTimeMs!;
  const uncertaintyMs = given.evidenceKind === "metadata" ? 1000 : 60_000;
  return {
    ...given,
    raw: "",
    own: given.evidenceKind !== "metadata",
    derived: false,
    uncertaintyMs,
    compare: {
      evidenceId: given.id,
      evidenceKind: given.evidenceKind,
      startPlainDateTimeMs,
      uncertaintyMs,
      // The camera's clock runs ahead, so it showed a later time than it was; an announced time is true already.
      evidencePlainDateTimeMs:
        given.evidenceKind === "metadata" ? startPlainDateTimeMs - source.correctionMs : startPlainDateTimeMs,
      convertedFromUTC: false,
      correctionMs: given.evidenceKind === "metadata" ? source.correctionMs : 0,
      differenceMs: 0,
      allowedMs: uncertaintyMs,
      verdict: given.chosen ? "chosen" : "agrees",
      enabled: given.enabled,
    },
  };
}
