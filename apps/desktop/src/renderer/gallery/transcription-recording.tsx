/**
 * States of the gallery for the room “Transkription”: the playback column of a recording (package B of Stufe 6):
 * a video and a sound recording, playing, with another recording's sound, with a missing original, with a file that
 * cannot be played, and while the medium loads. The session is `TRANSCRIPTION_VIEW` (`transcription-fixture.ts`);
 * listed in `states.tsx`.
 */
import type { Peaks } from "@feldspur/core/waveform";
import { useLayoutEffect, type ReactNode } from "react";
import type { SessionView, SourceNoteView, VolumeView } from "../../shared/api.ts";
import { showAfterSteps, showApp } from "./acting.tsx";
import { createFailure } from "./errors.tsx";
import { SESSION_ID } from "./fixtures.ts";
import type { GalleryState } from "./states.tsx";
import { withPlayableRecordings } from "./timeline-media.tsx";
import { TRANSCRIPTION_VIEW } from "./transcription-fixture.ts";

const ROOM = `/session/${SESSION_ID}/transcription`;

/** The playback column: the one section inside the room's right part. */
const RECORDING_PANE_SELECTOR = "main section section";
/** “Abspielen”: the first button of the column that runs a command with a key. */
const PLAYBACK_BUTTON_SELECTOR = `${RECORDING_PANE_SELECTOR} button[aria-keyshortcuts]:not(:disabled, [aria-disabled="true"])`;
/** The choice “Ton hören von”. */
const AUDIO_SOURCE_SELECT_SELECTOR = `${RECORDING_PANE_SELECTOR} select`;

/**
 * Waveform peaks in place of a real sound track: stretches of speech of uneven loudness with pauses between them,
 * the same for every file and every run.
 */
function createSpeechLikePeaks(fromMediaMs: number, toMediaMs: number, bucketCount: number): Peaks {
  const bucketMs = (toMediaMs - fromMediaMs) / bucketCount;
  const max = Float32Array.from({ length: bucketCount }, (_, bucketIndex) => {
    const mediaMs = fromMediaMs + bucketIndex * bucketMs;
    // Sentences of about four seconds with a breath between them, syllables within them.
    const sentenceLevel = Math.max(0, Math.sin((mediaMs / 4200) * Math.PI * 2) + 0.55);
    const syllableLevel = 0.55 + 0.45 * Math.sin((mediaMs / 260) * Math.PI * 2);
    const grain = ((Math.round(mediaMs / 40) * 53) % 23) / 23;
    return 0.09 * sentenceLevel * syllableLevel * (0.4 + 0.6 * grain);
  });
  return { fromMediaMs, toMediaMs, bucketMs, max, min: max.map((level) => -level), rms: max.map((level) => level / 2) };
}

/** A volume setting as the design shows it: matched automatically, “Leises anheben” on. */
const VOLUME: VolumeView = {
  setting: { mode: "auto", manualGainDb: 0, isCompressed: true },
  volumeLevelDb: -26,
  isVolumeLevelMeasured: true,
  appliedGainDb: 6,
};

/** The two notes of the design on V-02: one with a span of time around the point shown, one ticked off on a point. */
const NOTES: SourceNoteView[] = [
  {
    id: "note-span",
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
    source.kind === "video" || source.kind === "audio" ? { ...source, volume: VOLUME } : source,
  ),
  notes: NOTES,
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

const getSpeechLikePeaks: NonNullable<Parameters<typeof showApp>[1]>["getWaveformPeaks"] = async (
  _sourceId,
  fromMediaMs,
  toMediaMs,
  bucketCount,
) => createSpeechLikePeaks(fromMediaMs, toMediaMs, bucketCount);

/** The room with a recording open, its players able to play and its waveform drawn from made-up peaks. */
const showRecording = (search: string, sessionView: SessionView = RECORDING_VIEW) =>
  withPlayableRecordings(
    showApp(`${ROOM}?${search}`, { getSession: async () => sessionView, getWaveformPeaks: getSpeechLikePeaks }),
  );

/** What a medium reports when it has loaded: held back, the column stays as while a large file is being opened. */
const REPORTS_OF_LOADING = ["loadedmetadata"] as const;
/** What a medium reports when it stops: held back, the short stand-in recording seems to play on past its end. */
const REPORTS_OF_STOPPING = ["ended", "pause"] as const;

/**
 * Shows the state with some reports of its media kept from their players, so a state that a real, long file passes
 * through can be held still.
 *
 * @param heldBackReports The names of the media events that never arrive.
 */
function withMediaReportsHeldBack(heldBackReports: readonly string[], render: () => ReactNode): () => ReactNode {
  function HoldingBack() {
    // Before the first paint and before any medium can report: hears the report on its way down and stops it there.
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

/** The states of the playback column, in the order of the overview. */
export const TRANSCRIPTION_RECORDING_STATES: readonly GalleryState[] = [
  {
    id: "transcription-recording-video",
    design: "text-mitschreiben",
    group: "rooms/transcription",
    title: "Playback column of a video: picture with time and point, span, waveform with marks, buttons, heard source",
    render: showRecording("source=v2&at=502000"),
  },
  {
    id: "transcription-recording-audio",
    group: "rooms/transcription",
    title: "Playback column of a sound recording: a flat area with the icon in place of the picture",
    render: showRecording("source=a1&at=2362000"),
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
    title: "Playback column while the medium is not ready yet: progress on the picture, buttons greyed out",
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
