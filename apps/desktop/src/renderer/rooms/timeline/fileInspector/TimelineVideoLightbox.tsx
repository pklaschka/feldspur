import { Trans } from "@lingui/react/macro";
import { useEffect, useRef, useState } from "react";
import type { SessionView, SourceView } from "../../../../shared/api/index.ts";
import { PLAYBACK_KEY_SKIP_DURATION_MS } from "../../../../shared/playback-keys.ts";
import { useCommand } from "../../../commands/index.ts";
import { playback, usePlayback, useUncachedMediaAddress } from "../../../platform/index.ts";
import {
  AudioSourceSelect,
  VideoLightbox,
  type VideoLightboxLoadState,
  type VideoLightboxPlayback,
} from "../../../session/index.ts";
import {
  clampToRange,
  findRecordingRange,
  isAudioSourceAvailable,
  isRecordingCovering,
  type RecordingRange,
} from "../../../model/index.ts";
import { FAR_SKIP_DURATION_MS, SKIP_DURATION_MS, TIMELINE_COMMANDS } from "../commands.ts";
import { hasNoRecordingToPlay, timeline } from "../store.ts";
import { useVideoAtPlayhead } from "../playback/index.ts";

/** Properties of `TimelineVideoLightbox`. */
export interface TimelineVideoLightboxProps {
  /** Whether the video is in the lightbox. The caller holds this and sets it to false in `onClose`. */
  open: boolean;
  onClose: () => void;
  /** The selected file, a video. */
  source: SourceView;
  sessionView: SessionView;
  /** Leads to where missing originals are looked for (the page “Originaldateien”). */
  onSearchOriginals: () => void;
}

/** The room's commands behind the buttons of the video lightbox: here F8 and F9 have commands of their own. */
const TIMELINE_VIDEO_LIGHTBOX_PLAYBACK_COMMANDS = {
  togglePlayback: TIMELINE_COMMANDS.togglePlayback,
  skipBack: TIMELINE_COMMANDS.skipFiveSecondsBack,
  skipForward: TIMELINE_COMMANDS.skipFiveSecondsForward,
};
/** The room's commands on the arrow keys, which move the playhead in the video lightbox as well. */
const ARROW_KEY_COMMANDS = [
  TIMELINE_COMMANDS.skipBack,
  TIMELINE_COMMANDS.skipForward,
  TIMELINE_COMMANDS.skipFarBack,
  TIMELINE_COMMANDS.skipFarForward,
];

/**
 * The selected video of the time axis in the lightbox (“Groß ansehen” in its sidebar), in the same `VideoLightbox` as
 * in the room “Transkription”: the picture in step with the playhead, below it the recording's own stretch of the
 * axis with its mark at the playhead, “Abspielen” (F4 or the space bar, which plays everything under the playhead as on
 * the axis, from the start of the video while the playhead is outside it), “− 5 s” and “+ 5 s” (F8, F9); ← and → go a
 * second, with Shift ten, as in the room. A press in the seek bar moves the playhead of the axis. The picture is silent;
 * the sound comes from the axis, which plays every recording under the playhead together. “Ton hören von” chooses that
 * (“allen Aufnahmen”, as it opens), the video alone (“dieser Aufnahme”) or another recording that runs at the same time
 * alone; closed, or once the chosen one can no longer be heard, the axis plays all of them again. The axis has one
 * tempo, so “Tempo” rests here and says that only the room “Transkription” offers another. A video the browser cannot
 * play says so in the place of the picture. The seek bar marks the recording's transcript lines as there. A video without
 * a place on the axis stays on its first frame, and its buttons and its seek bar rest. They rest as well while a flow of
 * the task panel has players of its own (a suggestion is listened to, an anchor is set): the shared playback is theirs
 * then.
 */
export function TimelineVideoLightbox(props: TimelineVideoLightboxProps) {
  const { source } = props;
  const [videoLoadState, setVideoLoadState] = useState<VideoLightboxLoadState>("loading");
  const recordingRange = findRecordingRange(source);
  // As in the room (`useTimelinePlayback`): while a flow plays through the shared playback, the axis leaves it alone.
  const hasOwnPlayers = timeline.useValue((state) => state.taskPanelFlow !== null);
  const playableRecordingRange = hasOwnPlayers ? null : recordingRange;
  const isRecordingInLightbox = props.open && videoLoadState !== "unplayable";
  useSkipCommandsWithinRecording(playableRecordingRange, isRecordingInLightbox);
  useTogglePlaybackCommandWithinRecording(playableRecordingRange, isRecordingInLightbox);
  useOnlyAudibleSourceResetOnClose(props.open);
  useOnlyAudibleSourceResetWhenUnavailable(props.sessionView, source);
  return (
    <VideoLightbox
      open={props.open}
      // Opened again, the video is tried once more: its drive may be connected by then.
      onClose={() => {
        setVideoLoadState("loading");
        props.onClose();
      }}
      source={source}
      sessionView={props.sessionView}
      playback={getPlayheadPlaybackOfRecording(recordingRange)}
      playbackCommands={TIMELINE_VIDEO_LIGHTBOX_PLAYBACK_COMMANDS}
      furtherCommands={ARROW_KEY_COMMANDS}
      recordingDurationMs={
        recordingRange
          ? recordingRange.endPlainDateTimeMs - recordingRange.startPlainDateTimeMs
          : (source.durationMs ?? 0)
      }
      canPlay={playableRecordingRange !== null}
      videoLoadState={videoLoadState}
      // The picture is mounted anew and loads its file once more.
      onRetry={() => setVideoLoadState("loading")}
      onSearchOriginals={props.onSearchOriginals}
      // Only while it is open: closed, the footer is not shown, and the choice would follow the playhead unseen.
      audioSourceControl={
        props.open ? <TimelineAudioSourceChoice sessionView={props.sessionView} source={source} /> : null
      }
    >
      <VideoAtPlayhead source={source} recordingRange={recordingRange} onVideoLoadStateChange={setVideoLoadState} />
    </VideoLightbox>
  );
}

/**
 * “Ton hören von” below the video lightbox: which of the recordings under the playhead the axis lets sound. It opens on
 * “allen Aufnahmen”, the axis as it always plays; “dieser Aufnahme” or another recording that runs at the same time
 * lets that one sound alone, with the volume that applies to it (`onlyAudibleSourceId`). A line below says so while the
 * chosen recording does not run where the playhead stands, since nothing is heard then; not before the playhead has a
 * position.
 */
function TimelineAudioSourceChoice({
  sessionView,
  source,
}: Pick<TimelineVideoLightboxProps, "sessionView" | "source">) {
  const onlyAudibleSourceId = timeline.useValue((state) => state.onlyAudibleSourceId);
  const onlyAudibleSource = sessionView.sources.find((otherSource) => otherSource.id === onlyAudibleSourceId);
  // A chosen recording without a place on the time axis runs nowhere.
  const onlyAudibleRecordingRange = onlyAudibleSource ? findRecordingRange(onlyAudibleSource) : null;
  const isOnlyAudibleSourceSilentHere = usePlayback(
    (state) =>
      onlyAudibleSource !== undefined &&
      state.positionPlainDateTimeMs !== null &&
      (onlyAudibleRecordingRange === null ||
        !isRecordingCovering(onlyAudibleRecordingRange, state.positionPlainDateTimeMs)),
  );
  const audioSourceLabel = onlyAudibleSource?.label;
  return (
    <AudioSourceSelect
      sessionView={sessionView}
      source={source}
      offersAllRecordings
      audioSourceId={onlyAudibleSourceId}
      onChoose={(audibleSourceId) => timeline.send({ type: "setOnlyAudibleSource", sourceId: audibleSourceId })}
      hint={
        <Trans comment="Tooltip of the choice “Ton hören von” below a video of the time axis in the lightbox: one recording can be heard alone to check it; the choice lasts only while the video is in the lightbox">
          Zum Prüfen kannst du eine Aufnahme allein hören. Nach dem Schließen spielt die Zeitachse wieder alle
          Aufnahmen.
        </Trans>
      }
      notAudibleStatus={
        isOnlyAudibleSourceSilentHere ? (
          <Trans comment="Below “Ton hören von” under a video of the time axis in the lightbox, while the one recording chosen there does not run where the playhead stands, so nothing is heard; {audioSourceLabel}: its short label, like A-01">
            {audioSourceLabel} läuft hier nicht. Du hörst nichts.
          </Trans>
        ) : undefined
      }
    />
  );
}

/**
 * The silent picture of the video in the lightbox, at the frame under the playhead and running along while the axis plays. Once
 * the playhead is past the recording it shows the last frame, where the mark in the seek bar stands. Every time it is
 * mounted it reads the file anew.
 */
function VideoAtPlayhead(props: {
  source: SourceView;
  recordingRange: RecordingRange | null;
  onVideoLoadStateChange: (videoLoadState: VideoLightboxLoadState) => void;
}) {
  const mediaAddress = useUncachedMediaAddress(props.source.id);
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
      onLoadedMetadata={() => props.onVideoLoadStateChange("ready")}
      onError={() => props.onVideoLoadStateChange("unplayable")}
    />
  );
}

/**
 * Ends the choice under “Ton hören von” with the video lightbox: once it is closed, or gone with its sidebar, the axis
 * lets every recording sound again.
 */
function useOnlyAudibleSourceResetOnClose(isInLightbox: boolean): void {
  // Syncs the room's store, which the axis plays from, with the lightbox: the recording chosen in it is forgotten when
  // it is no longer shown. An effect, because the lightbox can also go without being closed (its sidebar is removed).
  useEffect(() => {
    if (!isInLightbox) return;
    return () => timeline.send({ type: "setOnlyAudibleSource", sourceId: null });
  }, [isInLightbox]);
}

/**
 * Ends the choice under “Ton hören von” when the recording chosen there can no longer be heard: its original turns out
 * to be missing or unreadable, or it left the session or the time of the video. The field then shows “allen Aufnahmen”,
 * and the axis plays them, instead of staying silent for a recording that is not offered any more.
 */
function useOnlyAudibleSourceResetWhenUnavailable(sessionView: SessionView, source: SourceView): void {
  const onlyAudibleSourceId = timeline.useValue((state) => state.onlyAudibleSourceId);
  const isChosenOneGone =
    onlyAudibleSourceId !== null && !isAudioSourceAvailable(sessionView, source, onlyAudibleSourceId);
  // Syncs the room's store, which the axis plays from, with the session as the main process last read it: a recording
  // that can no longer be heard is forgotten there, so it does not come back by itself when its file does.
  useEffect(() => {
    if (!isChosenOneGone) return;
    timeline.send({ type: "setOnlyAudibleSource", sourceId: null });
  }, [isChosenOneGone]);
}

/**
 * Keeps the skips of the room within the recording while it is in the lightbox: from wherever the playhead stands on the
 * axis they go on from the point the seek bar shows. The room's own skips (`useTimelinePlayback`) would move a playhead
 * outside the recording by five seconds, and nothing would move in the seek bar.
 */
function useSkipCommandsWithinRecording(recordingRange: RecordingRange | null, isInLightbox: boolean): void {
  const canSkip = recordingRange !== null && isInLightbox;
  const skipWithinRecording = (durationMs: number) => {
    if (!recordingRange) return;
    const positionPlainDateTimeMs = playback.get().positionPlainDateTimeMs ?? recordingRange.startPlainDateTimeMs;
    playback.seek(clampToRange(recordingRange, clampToRange(recordingRange, positionPlainDateTimeMs) + durationMs));
  };
  useCommand(TIMELINE_COMMANDS.skipFiveSecondsBack, () => skipWithinRecording(-PLAYBACK_KEY_SKIP_DURATION_MS), canSkip);
  useCommand(
    TIMELINE_COMMANDS.skipFiveSecondsForward,
    () => skipWithinRecording(PLAYBACK_KEY_SKIP_DURATION_MS),
    canSkip,
  );
  useCommand(TIMELINE_COMMANDS.skipBack, () => skipWithinRecording(-SKIP_DURATION_MS), canSkip);
  useCommand(TIMELINE_COMMANDS.skipForward, () => skipWithinRecording(SKIP_DURATION_MS), canSkip);
  useCommand(TIMELINE_COMMANDS.skipFarBack, () => skipWithinRecording(-FAR_SKIP_DURATION_MS), canSkip);
  useCommand(TIMELINE_COMMANDS.skipFarForward, () => skipWithinRecording(FAR_SKIP_DURATION_MS), canSkip);
}

/**
 * Lets “Abspielen” of the room begin inside the recording while it is in the lightbox: with the playhead before the
 * recording or at or past its end, it plays from the recording's start, as the seek bar, which then stands at one of its
 * ends, suggests. The room's own command (`useTimelinePlayback`) would play from the playhead, and the axis would sound
 * while neither the picture nor the mark in the seek bar moved.
 */
function useTogglePlaybackCommandWithinRecording(recordingRange: RecordingRange | null, isInLightbox: boolean): void {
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
      if (!isRecordingCovering(recordingRange, positionPlainDateTimeMs)) {
        playback.seek(recordingRange.startPlainDateTimeMs);
      }
      playback.play();
    },
    recordingRange !== null && isInLightbox && hasRecordingToPlay,
  );
}

/**
 * The shared playback of the session as the playback of one recording: its point is where the playhead stands in the
 * recording (its start while the playhead is before it, its end after it), and seeking moves the playhead.
 *
 * @param recordingRange Where the recording lies on the time axis; `null` for one without a place there, whose
 *   playback stands at its start and does not seek.
 */
function getPlayheadPlaybackOfRecording(recordingRange: RecordingRange | null): VideoLightboxPlayback {
  return {
    subscribe: playback.subscribe,
    getSnapshot: () => {
      const { positionPlainDateTimeMs, playing } = playback.get();
      const positionMediaMs =
        recordingRange === null || positionPlainDateTimeMs === null
          ? 0
          : clampToRange(recordingRange, positionPlainDateTimeMs) - recordingRange.startPlainDateTimeMs;
      return { positionMediaMs, isPlaying: playing };
    },
    seek: (positionMediaMs) => {
      if (recordingRange) playback.seek(recordingRange.startPlainDateTimeMs + positionMediaMs);
    },
  };
}
