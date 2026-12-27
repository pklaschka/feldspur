import { useRef, useState } from "react";
import type { SessionView, SourceView } from "../../../shared/api.ts";
import { PLAYBACK_KEY_SKIP_DURATION_MS } from "../../../shared/playback-keys.ts";
import { useCommand } from "../../commands/index.ts";
import { playback, useUnreadMediaAddress } from "../../platform/index.ts";
import {
  clampToRange,
  LargeVideoLightbox,
  type LargeVideoMediumState,
  type LargeVideoPlayback,
} from "../../session/index.ts";
import { FAR_SKIP_DURATION_MS, SKIP_DURATION_MS, TIMELINE_COMMANDS } from "./commands.ts";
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
 * axis), “− 5 s” and “+ 5 s” (F8, F9); ← and → go a second, with Shift ten, as in the room. A press in the strip moves the
 * playhead of the axis. The picture is silent; the
 * sound comes from the axis. A video the browser cannot play says so in the place of the picture. The axis has one
 * tempo and plays every recording's own sound, so “Tempo” and “Ton hören von” rest here and say that only
 * the room “Transkription” offers them. The strip marks the recording's transcript lines as there. A video without a place on the axis stays on its first frame, and its
 * buttons and its strip rest.
 */
export function LargeTimelineVideo(props: LargeTimelineVideoProps) {
  const { source } = props;
  const [mediumState, setMediumState] = useState<LargeVideoMediumState>("loading");
  const { startPlainDateTimeMs, endPlainDateTimeMs } = source;
  const recordingRange =
    startPlainDateTimeMs !== null && endPlainDateTimeMs !== null ? { startPlainDateTimeMs, endPlainDateTimeMs } : null;
  useSkipCommandsWithinRecording(recordingRange, props.open && mediumState !== "unplayable");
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
    >
      <VideoAtPlayhead source={source} recordingRange={recordingRange} onMediumStateChange={setMediumState} />
    </LargeVideoLightbox>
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
