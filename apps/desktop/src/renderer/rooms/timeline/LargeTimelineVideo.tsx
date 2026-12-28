import { Trans } from "@lingui/react/macro";
import { useEffect, useRef, useState } from "react";
import type { SessionView, SourceView } from "../../../shared/api.ts";
import { PLAYBACK_KEY_SKIP_DURATION_MS } from "../../../shared/playback-keys.ts";
import { useCommand } from "../../commands/index.ts";
import { playback, usePlayback, useUnreadMediaAddress } from "../../platform/index.ts";
import {
  AudioSourceSelect,
  clampToRange,
  isAudioSourceAvailable,
  isRecordingCovering,
  LargeVideoLightbox,
  type LargeVideoMediumState,
  type LargeVideoPlayback,
} from "../../session/index.ts";
import { FAR_SKIP_DURATION_MS, SKIP_DURATION_MS, TIMELINE_COMMANDS } from "./commands.ts";
import { hasNoRecordingToPlay, timeline } from "./store.ts";
import { useVideoAtPlayhead } from "./useVideoAtPlayhead.ts";

/** Properties of `LargeTimelineVideo`. */
export interface LargeTimelineVideoProps {
  /** Whether the video is shown large. The caller holds this and sets it to false in `onClose`. */
  open: boolean;
  onClose: () => void;
  /** The selected file, a video. */
  source: SourceView;
  sessionView: SessionView;
  /** Leads to where missing originals are looked for (the page “Originaldateien”). */
  onSearchOriginals: () => void;
}

/** Where a recording lies on the time axis (`PlainDateTimeMs`). */
interface RecordingRange {
  startPlainDateTimeMs: number;
  endPlainDateTimeMs: number;
}

/** The room's commands behind the buttons of the large video: here F8 and F9 have commands of their own. */
const PLAYBACK_COMMANDS = {
  togglePlayback: TIMELINE_COMMANDS.togglePlayback,
  skipBack: TIMELINE_COMMANDS.skipFiveSecondsBack,
  skipForward: TIMELINE_COMMANDS.skipFiveSecondsForward,
};
/** The room's commands on the arrow keys, which move the playhead in the large video as well. */
const ARROW_KEY_COMMANDS = [
  TIMELINE_COMMANDS.skipBack,
  TIMELINE_COMMANDS.skipForward,
  TIMELINE_COMMANDS.skipFarBack,
  TIMELINE_COMMANDS.skipFarForward,
];

/**
 * The selected video of the time axis shown large (“Groß ansehen” in its sidebar), in the same `LargeVideoLightbox` as
 * in the room “Transkription”: the picture in step with the playhead, below it the recording's own stretch of the
 * axis with its mark at the playhead, “Abspielen” (F4 or the space bar, which plays everything under the playhead as on the
 * axis, from the start of the video while the playhead is outside it), “− 5 s” and “+ 5 s” (F8, F9); ← and → go a second, with Shift ten, as in the room. A press in the strip moves the
 * playhead of the axis. The picture is silent; the sound comes from the axis, which plays every recording under the
 * playhead together. “Ton hören von” chooses that (“allen Aufnahmen”, as it opens), the video alone (“dieser Aufnahme”)
 * or another recording that runs at the same time alone; closed, or once the chosen one can no longer be heard, the axis
 * plays all of them again. The axis has one tempo, so “Tempo” rests here and says that only the room “Transkription” offers another. A video the browser cannot
 * play says so in the place of the picture. The strip marks the recording's transcript lines as there. A video without
 * a place on the axis stays on its first frame, and its buttons and its strip rest.
 */
export function LargeTimelineVideo(props: LargeTimelineVideoProps) {
  const { source } = props;
  const [mediumState, setMediumState] = useState<LargeVideoMediumState>("loading");
  const { startPlainDateTimeMs, endPlainDateTimeMs } = source;
  const recordingRange =
    startPlainDateTimeMs !== null && endPlainDateTimeMs !== null ? { startPlainDateTimeMs, endPlainDateTimeMs } : null;
  const isRecordingShownLarge = props.open && mediumState !== "unplayable";
  useSkipCommandsWithinRecording(recordingRange, isRecordingShownLarge);
  usePlaybackFromWithinRecording(recordingRange, isRecordingShownLarge);
  useAllRecordingsHeardAfterwards(props.open);
  useAllRecordingsHeardWithoutChosenOne(props.sessionView, source);
  return (
    <LargeVideoLightbox
      open={props.open}
      // Opened again, the video is tried once more: its drive may be connected by then.
      onClose={() => {
        setMediumState("loading");
        props.onClose();
      }}
      source={source}
      sessionView={props.sessionView}
      playback={getPlayheadPlaybackOfRecording(
        startPlainDateTimeMs ?? 0,
        endPlainDateTimeMs ?? startPlainDateTimeMs ?? 0,
      )}
      playbackCommands={PLAYBACK_COMMANDS}
      furtherCommands={ARROW_KEY_COMMANDS}
      recordingDurationMs={recordingRange ? endPlainDateTimeMs! - startPlainDateTimeMs! : (source.durationMs ?? 0)}
      canPlay={recordingRange !== null}
      mediumState={mediumState}
      // The picture is mounted anew and loads its file once more.
      onRetry={() => setMediumState("loading")}
      onSearchOriginals={props.onSearchOriginals}
      // Only while it is open: closed, the footer is not shown, and the choice would follow the playhead unseen.
      audioSourceChoice={props.open ? <HeardRecordingChoice sessionView={props.sessionView} source={source} /> : null}
    >
      <VideoAtPlayhead source={source} recordingRange={recordingRange} onMediumStateChange={setMediumState} />
    </LargeVideoLightbox>
  );
}

/**
 * “Ton hören von” below the large video: which of the recordings under the playhead the axis lets sound. It opens on
 * “allen Aufnahmen”, the axis as it always plays; “dieser Aufnahme” or another recording that runs at the same time
 * lets that one sound alone, with the volume that applies to it (`onlyHeardSourceId`). A line below says so while the
 * chosen recording does not run where the playhead stands, since nothing is heard then; not before the playhead has a
 * position.
 */
function HeardRecordingChoice({ sessionView, source }: Pick<LargeTimelineVideoProps, "sessionView" | "source">) {
  const onlyHeardSourceId = timeline.useValue((state) => state.onlyHeardSourceId);
  const onlyHeardSource = sessionView.sources.find((otherSource) => otherSource.id === onlyHeardSourceId);
  const isOnlyHeardSourceSilentHere = usePlayback(
    (state) =>
      onlyHeardSource !== undefined &&
      state.positionPlainDateTimeMs !== null &&
      !isSourceCovering(onlyHeardSource, state.positionPlainDateTimeMs),
  );
  const audioSourceLabel = onlyHeardSource?.label;
  return (
    <AudioSourceSelect
      sessionView={sessionView}
      source={source}
      offersAllRecordings
      heardSourceId={onlyHeardSourceId}
      onChoose={(heardSourceId) => timeline.send({ type: "setOnlyHeardSource", sourceId: heardSourceId })}
      hint={
        <Trans comment="Tooltip of the choice “Ton hören von” below a video of the time axis shown large: one recording can be heard alone to check it; the choice lasts only while the video is shown large">
          Zum Prüfen kannst du eine Aufnahme allein hören. Nach dem Schließen spielt die Zeitachse wieder alle
          Aufnahmen.
        </Trans>
      }
      notHeardStatus={
        isOnlyHeardSourceSilentHere ? (
          <Trans comment="Below “Ton hören von” under a video of the time axis shown large, while the one recording chosen there does not run where the playhead stands, so nothing is heard; {audioSourceLabel}: its short label, like A-01">
            {audioSourceLabel} läuft hier nicht. Du hörst nichts.
          </Trans>
        ) : undefined
      }
    />
  );
}

/**
 * The silent large picture of the video, at the frame under the playhead and running along while the axis plays. Once
 * the playhead is past the recording it shows the last frame, where the mark in the strip stands. Every time it is
 * mounted it reads the file anew.
 */
function VideoAtPlayhead(props: {
  source: SourceView;
  recordingRange: RecordingRange | null;
  onMediumStateChange: (mediumState: LargeVideoMediumState) => void;
}) {
  const mediaAddress = useUnreadMediaAddress(props.source.id);
  const video = useRef<HTMLVideoElement>(null);
  useVideoAtPlayhead(video, props.recordingRange, "lastFrame");
  return (
    // eslint-disable-next-line jsx-a11y/media-has-caption -- field recordings have no captions
    <video
      ref={video}
      src={mediaAddress}
      preload="metadata"
      muted
      playsInline
      onLoadedMetadata={() => props.onMediumStateChange("ready")}
      onError={() => props.onMediumStateChange("unplayable")}
    />
  );
}

/**
 * Ends the choice under “Ton hören von” with the large video: once it is closed, or gone with its sidebar, the axis
 * lets every recording sound again.
 */
function useAllRecordingsHeardAfterwards(isShownLarge: boolean): void {
  // Syncs the room's store, which the axis plays from, with the lightbox: the recording chosen in it is forgotten when
  // it is no longer shown. An effect, because the lightbox can also go without being closed (its sidebar is removed).
  useEffect(() => {
    if (!isShownLarge) return;
    return () => timeline.send({ type: "setOnlyHeardSource", sourceId: null });
  }, [isShownLarge]);
}

/**
 * Ends the choice under “Ton hören von” when the recording chosen there can no longer be heard: its original turns out
 * to be missing or unreadable, or it left the session or the time of the video. The field then shows “allen Aufnahmen”,
 * and the axis plays them, instead of staying silent for a recording that is not offered any more.
 */
function useAllRecordingsHeardWithoutChosenOne(sessionView: SessionView, source: SourceView): void {
  const onlyHeardSourceId = timeline.useValue((state) => state.onlyHeardSourceId);
  const isChosenOneGone = onlyHeardSourceId !== null && !isAudioSourceAvailable(sessionView, source, onlyHeardSourceId);
  // Syncs the room's store, which the axis plays from, with the session as the main process last read it: a recording
  // that can no longer be heard is forgotten there, so it does not come back by itself when its file does.
  useEffect(() => {
    if (isChosenOneGone) timeline.send({ type: "setOnlyHeardSource", sourceId: null });
  }, [isChosenOneGone]);
}

/**
 * Keeps the skips of the room within the recording while it is shown large: from wherever the playhead stands on the
 * axis they go on from the point the strip shows. The room's own skips (`useTimelinePlayback`) would move a playhead
 * outside the recording by five seconds, and nothing would move in the strip.
 */
function useSkipCommandsWithinRecording(recordingRange: RecordingRange | null, isShownLarge: boolean): void {
  const canSkip = recordingRange !== null && isShownLarge;
  const skipBy = (durationMs: number) => {
    if (!recordingRange) return;
    const positionPlainDateTimeMs = playback.get().positionPlainDateTimeMs ?? recordingRange.startPlainDateTimeMs;
    playback.seek(clampToRange(recordingRange, clampToRange(recordingRange, positionPlainDateTimeMs) + durationMs));
  };
  useCommand(TIMELINE_COMMANDS.skipFiveSecondsBack, () => skipBy(-PLAYBACK_KEY_SKIP_DURATION_MS), canSkip);
  useCommand(TIMELINE_COMMANDS.skipFiveSecondsForward, () => skipBy(PLAYBACK_KEY_SKIP_DURATION_MS), canSkip);
  useCommand(TIMELINE_COMMANDS.skipBack, () => skipBy(-SKIP_DURATION_MS), canSkip);
  useCommand(TIMELINE_COMMANDS.skipForward, () => skipBy(SKIP_DURATION_MS), canSkip);
  useCommand(TIMELINE_COMMANDS.skipFarBack, () => skipBy(-FAR_SKIP_DURATION_MS), canSkip);
  useCommand(TIMELINE_COMMANDS.skipFarForward, () => skipBy(FAR_SKIP_DURATION_MS), canSkip);
}

/**
 * Lets “Abspielen” of the room begin inside the recording while it is shown large: with the playhead before the
 * recording or at or past its end, it plays from the recording's start, as the strip, which then stands at one of its
 * ends, suggests. The room's own command (`useTimelinePlayback`) would play from the playhead, and the axis would sound
 * while neither the picture nor the mark in the strip moved.
 */
function usePlaybackFromWithinRecording(recordingRange: RecordingRange | null, isShownLarge: boolean): void {
  const hasRecordingToPlay = !timeline.useValue(hasNoRecordingToPlay);
  useCommand(
    TIMELINE_COMMANDS.togglePlayback,
    () => {
      if (!recordingRange) return;
      const { playing, positionPlainDateTimeMs } = playback.get();
      if (playing) {
        playback.pause();
        return;
      }
      if (positionPlainDateTimeMs === null || !isRecordingCovering(recordingRange, positionPlainDateTimeMs)) {
        playback.seek(recordingRange.startPlainDateTimeMs);
      }
      playback.play();
    },
    recordingRange !== null && isShownLarge && hasRecordingToPlay,
  );
}

/**
 * The shared playback of the session as the playback of one recording: its point is where the playhead stands in the
 * recording (its start while the playhead is before it, its end after it), and seeking moves the playhead.
 *
 * @param startPlainDateTimeMs, endPlainDateTimeMs Where the recording lies on the time axis.
 */
function getPlayheadPlaybackOfRecording(startPlainDateTimeMs: number, endPlainDateTimeMs: number): LargeVideoPlayback {
  const recordingDurationMs = endPlainDateTimeMs - startPlainDateTimeMs;
  return {
    subscribe: playback.subscribe,
    getSnapshot: () => {
      const { positionPlainDateTimeMs, playing } = playback.get();
      const positionMediaMs = (positionPlainDateTimeMs ?? startPlainDateTimeMs) - startPlainDateTimeMs;
      return { positionMediaMs: Math.min(recordingDurationMs, Math.max(0, positionMediaMs)), isPlaying: playing };
    },
    seek: (positionMediaMs) => playback.seek(startPlainDateTimeMs + positionMediaMs),
  };
}

/**
 * Whether a file runs at a moment of the time axis; not without a place on it.
 */
function isSourceCovering(
  source: Pick<SourceView, "startPlainDateTimeMs" | "endPlainDateTimeMs">,
  plainDateTimeMs: number,
): boolean {
  const { startPlainDateTimeMs, endPlainDateTimeMs } = source;
  return (
    startPlainDateTimeMs !== null &&
    endPlainDateTimeMs !== null &&
    isRecordingCovering({ startPlainDateTimeMs, endPlainDateTimeMs }, plainDateTimeMs)
  );
}
