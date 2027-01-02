import { SECOND_DURATION_MS } from "@feldspur/core/time";
import { useEffect, useRef, useState } from "react";
import type { SessionView, SourceView } from "../../../../shared/api/index.ts";
import { PLAYBACK_KEY_SKIP_DURATION_MS } from "../../../../shared/playback-keys.ts";
import { useCommand } from "../../../commands/index.ts";
import { useUncachedMediaAddress } from "../../../platform/index.ts";
import {
  createVideoElementPlayback,
  PlaybackActionSign,
  usePlaybackActionSign,
  VideoLightbox,
  type VideoLightboxLoadState,
  type VideoElementPlayback,
} from "../../../session/index.ts";
import { MATERIAL_COMMANDS } from "../commands.ts";

/** Properties of `MaterialVideoLightbox`. */
export interface MaterialVideoLightboxProps {
  /** The file, a video. */
  source: SourceView;
  sessionView: SessionView;
  onClose: () => void;
  /** Leads to where missing originals are looked for (the page “Originaldateien”). */
  onSearchOriginals: () => void;
}

/** The room's commands behind the buttons of the video lightbox. */
const MATERIAL_VIDEO_LIGHTBOX_PLAYBACK_COMMANDS = {
  togglePlayback: MATERIAL_COMMANDS.toggleVideoLightboxPlayback,
  skipBack: MATERIAL_COMMANDS.skipVideoLightboxBack,
  skipForward: MATERIAL_COMMANDS.skipVideoLightboxForward,
};

/**
 * A video of the room “Material” in the lightbox (“Groß ansehen” in its menu), in the same `VideoLightbox` as on the
 * time axis: the picture, below it the recording's seek bar with its transcript lines, “Abspielen” (F4 or the space
 * bar), “− 5 s” and “+ 5 s” (F8, F9). The room has no playback of its own, so the video plays by itself, with its own
 * sound, from its start; “Tempo” and “Ton hören von” rest and say that only the room “Transkription” offers them. A
 * click on the picture plays or pauses, and a brief sign on it says which. Mounted while it is shown; closing it ends
 * the playback. A video that cannot be played says so on the stage, with “Erneut laden” and, for a missing original,
 * the way to “Originaldateien”.
 */
export function MaterialVideoLightbox({ source, sessionView, onClose, onSearchOriginals }: MaterialVideoLightboxProps) {
  const [videoPlayback] = useState(createVideoElementPlayback);
  // The length the file itself reports once it is loaded; `null` before that.
  const [loadedDurationMs, setLoadedDurationMs] = useState<number | null>(null);
  const [videoLoadState, setVideoLoadState] = useState<VideoLightboxLoadState>("loading");
  const canPlay = videoLoadState === "ready";
  useCommand(MATERIAL_COMMANDS.toggleVideoLightboxPlayback, videoPlayback.togglePlayback, canPlay);
  useCommand(
    MATERIAL_COMMANDS.skipVideoLightboxBack,
    () => videoPlayback.skip(-PLAYBACK_KEY_SKIP_DURATION_MS),
    canPlay,
  );
  useCommand(
    MATERIAL_COMMANDS.skipVideoLightboxForward,
    () => videoPlayback.skip(PLAYBACK_KEY_SKIP_DURATION_MS),
    canPlay,
  );
  return (
    <VideoLightbox
      open
      onClose={onClose}
      source={source}
      sessionView={sessionView}
      playback={videoPlayback}
      playbackCommands={MATERIAL_VIDEO_LIGHTBOX_PLAYBACK_COMMANDS}
      recordingDurationMs={loadedDurationMs ?? source.durationMs ?? 0}
      canPlay={canPlay}
      videoLoadState={videoLoadState}
      // The picture is remounted and loads its file again.
      onRetry={() => setVideoLoadState("loading")}
      onSearchOriginals={onSearchOriginals}
    >
      <VideoWithOwnPlayback
        source={source}
        videoPlayback={videoPlayback}
        onLoaded={(durationMs) => {
          setLoadedDurationMs(durationMs);
          setVideoLoadState("ready");
        }}
        onUnplayable={() => setVideoLoadState("unplayable")}
      />
    </VideoLightbox>
  );
}

/** The picture of the video, which plays with its own sound. Every time it is mounted it reads the file again. */
function VideoWithOwnPlayback(props: {
  source: SourceView;
  videoPlayback: VideoElementPlayback;
  /** The file can be played; `durationMs`: how long it is. */
  onLoaded: (durationMs: number) => void;
  onUnplayable: () => void;
}) {
  const { source, videoPlayback } = props;
  const mediaAddress = useUncachedMediaAddress(source.id);
  const video = useRef<HTMLVideoElement>(null);
  const { shownSign, showSign, hideSign } = usePlaybackActionSign();
  const togglePlaybackOnClick = () => {
    showSign(videoPlayback.getSnapshot().isPlaying ? "pause" : "play");
    videoPlayback.togglePlayback();
  };
  // Syncs the playback, which lives outside React, with the video element: it plays the one that is mounted, and lets
  // go of it (paused) when “Erneut laden” mounts another or the lightbox closes.
  useEffect(() => (video.current ? videoPlayback.attach(video.current) : undefined), [videoPlayback]);
  return (
    <>
      {/* eslint-disable-next-line jsx-a11y/media-has-caption, jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- field recordings have no captions; the click is a shortcut for the pointer, the keyboard has “Abspielen” below it and the space bar */}
      <video
        ref={video}
        src={mediaAddress}
        preload="metadata"
        playsInline
        onLoadedMetadata={(event) => props.onLoaded(getLoadedVideoDurationMs(event.currentTarget, source))}
        onError={props.onUnplayable}
        onClick={togglePlaybackOnClick}
      />
      <PlaybackActionSign shownSign={shownSign} onFaded={hideSign} />
    </>
  );
}

/**
 * The length of a loaded video in whole ms: what the file itself reports, or, where it reports none (a stream without
 * an end), what the project noted when it collected the file.
 */
function getLoadedVideoDurationMs(videoElement: HTMLVideoElement, source: Pick<SourceView, "durationMs">): number {
  return Number.isFinite(videoElement.duration)
    ? Math.round(videoElement.duration * SECOND_DURATION_MS)
    : (source.durationMs ?? 0);
}
