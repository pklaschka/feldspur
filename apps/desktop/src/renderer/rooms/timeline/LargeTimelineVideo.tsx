import { useRef, useState } from "react";
import type { SessionView, SourceView } from "../../../shared/api.ts";
import { runCommand } from "../../commands/index.ts";
import { playback, useMediaAddress } from "../../platform/index.ts";
import { LargeVideoLightbox, type LargeVideoPlayback } from "../../session/index.ts";
import { TIMELINE_COMMANDS } from "./commands.ts";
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

/**
 * The selected video of the time axis shown large (“Groß ansehen” in its sidebar), in the same `LargeVideoLightbox` as
 * in the room “Transkription”: the picture in step with the playhead, below it the recording's own stretch of the
 * axis with its mark at the playhead, “Abspielen” (F4 or the space bar, which plays everything under the playhead as on the
 * axis), “− 5 s” and “+ 5 s” (F8, F9). A press in the strip moves the playhead of the axis. The picture is silent; the
 * sound comes from the axis. A video the browser cannot play says so in the place of the picture. The axis has one
 * tempo, so there is no tempo menu here. A video without a place on the axis stays on its first frame, and its
 * buttons and its strip rest.
 */
export function LargeTimelineVideo(props: LargeTimelineVideoProps) {
  const { source } = props;
  const [isUnplayable, setIsUnplayable] = useState(false);
  const { startPlainDateTimeMs, endPlainDateTimeMs } = source;
  const recordingRange =
    startPlainDateTimeMs !== null && endPlainDateTimeMs !== null ? { startPlainDateTimeMs, endPlainDateTimeMs } : null;
  return (
    <LargeVideoLightbox
      open={props.open}
      // Opened again, the video is tried once more: its drive may be connected by then.
      onClose={() => {
        setIsUnplayable(false);
        props.onClose();
      }}
      source={source}
      sessionView={props.sessionView}
      playback={getPlayheadPlaybackOfRecording(
        startPlainDateTimeMs ?? 0,
        endPlainDateTimeMs ?? startPlainDateTimeMs ?? 0,
      )}
      recordingDurationMs={recordingRange ? endPlainDateTimeMs! - startPlainDateTimeMs! : (source.durationMs ?? 0)}
      canPlay={recordingRange !== null}
      isUnplayable={isUnplayable}
      onSearchOriginals={props.onSearchOriginals}
    >
      <VideoAtPlayhead source={source} recordingRange={recordingRange} onUnplayable={() => setIsUnplayable(true)} />
    </LargeVideoLightbox>
  );
}

/**
 * The silent large picture of the video, at the frame under the playhead and running along while the axis plays. Once
 * the playhead is past the recording it shows the last frame, where the mark in the strip stands.
 */
function VideoAtPlayhead(props: {
  source: SourceView;
  recordingRange: RecordingRange | null;
  onUnplayable: () => void;
}) {
  const getMediaAddress = useMediaAddress();
  const video = useRef<HTMLVideoElement>(null);
  useVideoAtPlayhead(video, props.recordingRange, "lastFrame");
  return (
    // eslint-disable-next-line jsx-a11y/media-has-caption -- field recordings have no captions
    <video
      ref={video}
      src={getMediaAddress(props.source.id)}
      preload="metadata"
      muted
      playsInline
      onError={props.onUnplayable}
    />
  );
}

/**
 * The shared playback of the session as the playback of one recording: its point is where the playhead stands in the
 * recording (its start while the playhead is before it, its end after it), seeking moves the playhead, and
 * “Abspielen” is the room's command, so it plays and rests exactly as the button above the axis.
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
    togglePlayback: () => void runCommand(TIMELINE_COMMANDS.togglePlayback),
    seek: (positionMediaMs) => playback.seek(startPlainDateTimeMs + positionMediaMs),
  };
}
