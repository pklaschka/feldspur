/**
 * States of the gallery for the room “Transkription”: the playback column of a recording: a video
 * and a sound recording, playing, with another recording's sound, with a missing original, with a file that cannot be
 * played, and while the media element loads. The session is `TRANSCRIPTION_VIEW` (`transcription-fixture.ts`); listed
 * in `states.tsx`.
 */
import { useLayoutEffect, type ReactNode } from "react";
import type { SessionView, SourceNoteView } from "../../../shared/api/index.ts";
import { showAfterSteps, showApp } from "../acting.tsx";
import { createFailure } from "../errors.tsx";
import { SESSION_ID } from "../fixtures/index.ts";
import { WindowFrame } from "../stage/index.ts";
import { MediaAddressProvider } from "../../platform/index.ts";
import { withHeldPlaybackActionSign } from "./heldPlaybackActionSign.tsx";
// 320 × 180: the large view has to enlarge it.
import LOW_RESOLUTION_VIDEO_ADDRESS from "../recording-still.webm?inline";
import { getSilentRecordingAddress, withPlayableRecordings } from "../timeline/index.ts";
import { TRANSCRIPTION_VIEW } from "./transcription-fixture.ts";
import { DESIGN_VOLUME, getSpeechLikePeaks, showRoomWithPlayableRecordings } from "./transcription-playback.tsx";
import type { GalleryState } from "../galleryState.ts";

const ROOM = `/session/${SESSION_ID}/transcription`;

/** The playback column: the one section inside the room's right part. */
const RECORDING_PANE_SELECTOR = "main section section";
/** “Abspielen” or “Anhalten” by its key, in the column and in the lightbox, while it can be pressed. */
const ENABLED_PLAYBACK_BUTTON_SELECTOR = 'button[aria-keyshortcuts~="F4"]:not(:disabled, [aria-disabled="true"])';
/** “Abspielen” of the column by its key, once the recording can be played. */
const PLAYBACK_BUTTON_SELECTOR = `${RECORDING_PANE_SELECTOR} ${ENABLED_PLAYBACK_BUTTON_SELECTOR}`;
/** The video of the column, once it can be played. */
const PLAYABLE_VIDEO_SELECTOR = `${RECORDING_PANE_SELECTOR}:has(${ENABLED_PLAYBACK_BUTTON_SELECTOR}) figure video`;
/** The video in the lightbox, once it can be played. */
const LIGHTBOX_VIDEO_SELECTOR = `dialog[open]:has(${ENABLED_PLAYBACK_BUTTON_SELECTOR}) video`;
/** “Groß ansehen” in the corner of the video: the one button of the column that opens a dialog. */
const ENLARGE_BUTTON_SELECTOR = `${RECORDING_PANE_SELECTOR} figure button[aria-haspopup="dialog"]`;
/** The choice “Ton hören von”. */
const AUDIO_SOURCE_SELECT_SELECTOR = `${RECORDING_PANE_SELECTOR} select`;

/** The videos of the session. */
const VIDEO_IDS = new Set(
  TRANSCRIPTION_VIEW.sources.filter((source) => source.sourceKind === "video").map((source) => source.id),
);

/** The two notes of the design on V-02: one with a time range around the point shown, one ticked off on a point. */
const NOTES: SourceNoteView[] = [
  {
    id: "note-range",
    sourceId: "v2",
    fromMediaMs: 505_000,
    toMediaMs: 512_000,
    text: "noch mitschreiben, Händlerin erzählt vom Umzug",
    done: false,
  },
  { id: "note-point", sourceId: "v2", fromMediaMs: 498_000, toMediaMs: 498_000, text: "Namen prüfen", done: true },
];

/** The session of the design with volume settings on its recordings and the notes on V-02. */
const RECORDING_VIEW: SessionView = {
  ...TRANSCRIPTION_VIEW,
  sources: TRANSCRIPTION_VIEW.sources.map((source) =>
    source.sourceKind === "video" || source.sourceKind === "audio" ? { ...source, volume: DESIGN_VOLUME } : source,
  ),
  sourceNotes: NOTES,
};

/** The same session with a recording whose file and device have long names, and which has no time of day. */
const LONG_NAMES_VIEW: SessionView = {
  ...RECORDING_VIEW,
  sources: RECORDING_VIEW.sources.map((source) =>
    source.id === "v2"
      ? {
          ...source,
          fileName: "2026-09-14_Wochenmarkt_zweiter_Besuch_Kamera_Stativ_Gesamtaufnahme_Teil_2_final.MP4",
          deviceLabel: "Kamera auf dem Stativ am Brunnen, geliehen vom Institut",
          startPlainDateTimeMs: null,
          endPlainDateTimeMs: null,
        }
      : source,
  ),
};

/** The same session with a video of 12 s, shorter than what the waveform shows (30 s). */
const SHORT_VIDEO_VIEW: SessionView = {
  ...RECORDING_VIEW,
  sources: RECORDING_VIEW.sources.map((source) => (source.id === "v2" ? { ...source, durationMs: 12_000 } : source)),
};

/**
 * What a media element reports when it has loaded: held back, the column stays as while a large file is being opened.
 */
const REPORTS_OF_LOADING = ["loadedmetadata"] as const;
/**
 * What a media element reports when it stops: held back, the short stand-in recording seems to play on past its end.
 */
const REPORTS_OF_STOPPING = ["ended", "pause"] as const;

const SHOW_VIDEO = showRecording("source=v2&at=502000");
/** The same without players of its own (`showLowResolutionVideo` brings them). */
const SHOW_ROOM_WITH_VIDEO = showApp(`${ROOM}?source=v2`, {
  getSession: async () => RECORDING_VIEW,
  getWaveformPeaks: getSpeechLikePeaks,
});

/** The states of the playback column, in the order of the overview. */
export const TRANSCRIPTION_RECORDING_STATES: readonly GalleryState[] = [
  {
    id: "transcription-recording-video",
    design: "text-mitschreiben",
    group: "rooms/transcription",
    title:
      "Playback column of a video: picture with time and point, “Ausschnitt”, waveform with marks, buttons, audible source",
    render: SHOW_VIDEO,
  },
  {
    id: "transcription-recording-video-window-2560x1340",
    group: "rooms/transcription",
    title: "Playback column of a video in a large window: the picture grows with it",
    render: () => (
      <WindowFrame width={2560} height={1340}>
        {SHOW_VIDEO()}
      </WindowFrame>
    ),
  },
  {
    id: "transcription-recording-video-lightbox",
    group: "rooms/transcription",
    title:
      "Video of the open recording in the lightbox (“Groß ansehen”): its seek bar with the strokes of the transcript lines, the buttons, tempo and audible source",
    render: showAfterSteps([{ click: ENLARGE_BUTTON_SELECTOR }], SHOW_VIDEO),
  },
  {
    id: "transcription-recording-video-lightbox-long-names",
    group: "rooms/transcription",
    title:
      "Video with long names and without a time of day in the lightbox: the seek bar counts the file's own time, the top line gives way",
    render: showAfterSteps([{ click: ENLARGE_BUTTON_SELECTOR }], showRecording("source=v2&at=502000", LONG_NAMES_VIEW)),
  },
  {
    id: "transcription-recording-video-lightbox-low-resolution",
    group: "rooms/transcription",
    title: "Video of low resolution (320 × 180) in the lightbox: as large as the room allows",
    render: showAfterSteps([{ click: ENLARGE_BUTTON_SELECTOR }], showLowResolutionVideo),
  },
  {
    id: "transcription-recording-video-click-plays",
    group: "rooms/transcription",
    title: "A click on the video plays it: the brief sign “play” in its middle",
    render: withHeldPlaybackActionSign(showAfterSteps([{ click: PLAYABLE_VIDEO_SELECTOR }], showLowResolutionVideo)),
  },
  {
    id: "transcription-recording-video-lightbox-click-pauses",
    group: "rooms/transcription",
    title: "A click on the playing video in the lightbox pauses it: the brief sign “pause” in its middle",
    render: withHeldPlaybackActionSign(
      withMediaReportsHeldBack(
        REPORTS_OF_STOPPING,
        showAfterSteps(
          [{ click: PLAYBACK_BUTTON_SELECTOR }, { click: ENLARGE_BUTTON_SELECTOR }, { click: LIGHTBOX_VIDEO_SELECTOR }],
          showLowResolutionVideo,
        ),
      ),
    ),
  },
  {
    id: "transcription-recording-audio",
    group: "rooms/transcription",
    title: "Playback column of a sound recording: a flat area with the icon in place of the picture",
    render: showRecording("source=a1&at=2362000"),
  },
  {
    id: "transcription-recording-short",
    group: "rooms/transcription",
    title: "Playback column of a video shorter than the waveform's window: the middle line ends with the file",
    render: showRecording("source=v2&at=4000", SHORT_VIDEO_VIEW),
  },
  {
    id: "transcription-recording-playing",
    group: "rooms/transcription",
    title: "Playback column while the recording plays: the main button reads “Anhalten”",
    render: withMediaReportsHeldBack(
      REPORTS_OF_STOPPING,
      showAfterSteps([{ click: PLAYBACK_BUTTON_SELECTOR }], showRecording("source=v2&at=502000")),
    ),
  },
  {
    id: "transcription-recording-other-sound",
    group: "rooms/transcription",
    title: "Playback column with the recorder's sound chosen for the video's picture",
    render: showAfterSteps([{ type: "a1", into: AUDIO_SOURCE_SELECT_SELECTOR }], showRecording("source=v2&at=502000")),
  },
  {
    id: "transcription-recording-missing-original",
    group: "rooms/transcription",
    title: "Playback column of a recording whose original is missing: a note in place of picture and waveform",
    render: showRecording("source=v4"),
  },
  {
    id: "transcription-recording-unplayable",
    group: "rooms/transcription",
    title: "Playback column of a file that cannot be played: the sentence below the picture, buttons greyed out",
    // The gallery's picture stands in for the original here, which no player can play.
    render: showApp(`${ROOM}?source=v2`, {
      getSession: async () => RECORDING_VIEW,
      getWaveformPeaks: getSpeechLikePeaks,
    }),
  },
  {
    id: "transcription-recording-loading",
    group: "rooms/transcription",
    title: "Playback column while the media element is not ready yet: progress on the picture, buttons greyed out",
    render: withMediaReportsHeldBack(REPORTS_OF_LOADING, showRecording("source=v2&at=502000")),
  },
  {
    id: "transcription-recording-waveform-error",
    group: "rooms/transcription",
    title: "Playback column when the waveform cannot be computed: the sentence and the error below a flat line",
    render: withPlayableRecordings(
      showApp(`${ROOM}?source=v2&at=502000`, {
        getSession: async () => RECORDING_VIEW,
        getWaveformPeaks: () =>
          Promise.reject(createFailure("media/process.toolFailed", "outside", { tool: "ffmpeg" })),
      }),
    ),
  },
  {
    id: "transcription-recording-long-names",
    group: "rooms/transcription",
    title: "Playback column of a recording with long names and without a time of day: only the point on the picture",
    render: showRecording("source=v2&at=502000", LONG_NAMES_VIEW),
  },
];

/** The room with a recording open, its players able to play and its waveform drawn from made-up peaks. */
function showRecording(search: string, sessionView: SessionView = RECORDING_VIEW) {
  return showRoomWithPlayableRecordings(`${ROOM}?${search}`, { getSession: async () => sessionView });
}

/** The room with V-02 open, a video with a real picture of low resolution; sound recordings stay silent. */
function showLowResolutionVideo(): ReactNode {
  const getAddress = (sourceId: string) =>
    VIDEO_IDS.has(sourceId) ? LOW_RESOLUTION_VIDEO_ADDRESS : getSilentRecordingAddress();
  return <MediaAddressProvider value={getAddress}>{SHOW_ROOM_WITH_VIDEO()}</MediaAddressProvider>;
}

/**
 * Shows the state with some reports of its media kept from their players, so a state that a real, long file passes
 * through can be held still.
 *
 * @param heldBackReports The names of the media events that never arrive.
 */
function withMediaReportsHeldBack(heldBackReports: readonly string[], render: () => ReactNode): () => ReactNode {
  function HoldingBack() {
    // Before the first paint and before any media element can report: listens for the report on its way down and stops
    // it there.
    useLayoutEffect(() => {
      const listening = new AbortController();
      const stopReport = (event: Event) => event.stopImmediatePropagation();
      for (const report of heldBackReports)
        document.addEventListener(report, stopReport, { capture: true, signal: listening.signal });
      return () => listening.abort();
    }, []);
    return render();
  }
  return () => <HoldingBack />;
}
