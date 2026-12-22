/**
 * States of the gallery for the room “Transkription”: the playback column of a recording (package B of Stufe 6):
 * a video and a sound recording, playing, with another recording's sound, with a missing original, with a file that
 * cannot be played, and while the medium loads. The session is `TRANSCRIPTION_VIEW` (`transcription-fixture.ts`);
 * listed in `states.tsx`.
 */
import type { Peaks } from "@feldspur/core/waveform";
import { useLayoutEffect, type ReactNode } from "react";
import type { SessionView } from "../../shared/api.ts";
import { showAfterSteps, showApp } from "./acting.tsx";
import { SESSION_ID } from "./fixtures.ts";
import type { GalleryState } from "./states.tsx";
import { withPlayableRecordings } from "./timeline-media.tsx";
import { TRANSCRIPTION_VIEW } from "./transcription-fixture.ts";

const ROOM = `/session/${SESSION_ID}/transcription`;

/** The playback column: the one section inside the room's right part. */
const RECORDING_PANE_SELECTOR = "main section section";
/** “Abspielen”: the first button of the column that runs a command with a key. */
const PLAYBACK_BUTTON_SELECTOR = `${RECORDING_PANE_SELECTOR} button[aria-keyshortcuts]`;
/** The choice “Ton hören von”. */
const HEARD_SOURCE_SELECT_SELECTOR = `${RECORDING_PANE_SELECTOR} select`;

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

/** The room with a recording open, its players able to play and its waveform drawn from made-up peaks. */
const showRecording = (search: string, sessionView: SessionView = TRANSCRIPTION_VIEW) =>
  withPlayableRecordings(
    showApp(`${ROOM}?${search}`, {
      getSession: async () => sessionView,
      getWaveformPeaks: async (_sourceId, fromMediaMs, toMediaMs, bucketCount) =>
        createSpeechLikePeaks(fromMediaMs, toMediaMs, bucketCount),
    }),
  );

/**
 * Shows the state with media that never get ready: the word that a medium has loaded is kept from its player, so the
 * column stays as it is while a large file is being opened.
 */
function withMediaThatNeverLoad(render: () => ReactNode): () => ReactNode {
  function NeverLoading() {
    // Before the first paint and before any medium can report: hears the report on its way down and stops it there.
    useLayoutEffect(() => {
      const listening = new AbortController();
      const stopReport = (event: Event) => event.stopImmediatePropagation();
      document.addEventListener("loadedmetadata", stopReport, { capture: true, signal: listening.signal });
      return () => listening.abort();
    }, []);
    return render();
  }
  return () => <NeverLoading />;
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
    render: showAfterSteps([{ click: PLAYBACK_BUTTON_SELECTOR }], showRecording("source=v2&at=502000")),
  },
  {
    id: "transcription-recording-other-sound",
    group: "rooms/transcription",
    title: "Playback column with the recorder's sound chosen for the video's picture",
    render: showAfterSteps([{ type: "a1", into: HEARD_SOURCE_SELECT_SELECTOR }], showRecording("source=v2&at=502000")),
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
      getSession: async () => TRANSCRIPTION_VIEW,
      getWaveformPeaks: async (_sourceId, fromMediaMs, toMediaMs, bucketCount) =>
        createSpeechLikePeaks(fromMediaMs, toMediaMs, bucketCount),
    }),
  },
  {
    id: "transcription-recording-loading",
    group: "rooms/transcription",
    title: "Playback column while the medium is not ready yet: progress on the picture, buttons greyed out",
    render: withMediaThatNeverLoad(showRecording("source=v2&at=502000")),
  },
];
