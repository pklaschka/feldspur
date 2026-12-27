import { SECOND_DURATION_MS } from "@feldspur/core/time";
import { useEffect, useRef, useState } from "react";
import type { SessionView, SourceView } from "../../../shared/api.ts";
import { PLAYBACK_KEY_SKIP_DURATION_MS } from "../../../shared/playback-keys.ts";
import { useCommand } from "../../commands/index.ts";
import { useMediaAddress } from "../../platform/index.ts";
import { createVideoElementPlayback, LargeVideoLightbox } from "../../session/index.ts";
import { MATERIAL_COMMANDS } from "./commands.ts";

/** Properties of `LargeMaterialVideo`. */
export interface LargeMaterialVideoProps {
  /** The file, a video. */
  source: SourceView;
  sessionView: SessionView;
  onClose: () => void;
  /** Leads to where missing originals are looked for (the page “Originaldateien”). */
  onSearchOriginals: () => void;
}

/** The room's commands behind the buttons of the large video. */
const PLAYBACK_COMMANDS = {
  togglePlayback: MATERIAL_COMMANDS.toggleLargeVideoPlayback,
  skipBack: MATERIAL_COMMANDS.skipLargeVideoBack,
  skipForward: MATERIAL_COMMANDS.skipLargeVideoForward,
};

/**
 * A video of the room “Material” shown large (“Groß ansehen” in its menu), in the same `LargeVideoLightbox` as on the
 * time axis: the picture, below it the recording's strip with its transcript lines, “Abspielen” (F4 or the space
 * bar), “− 5 s” and “+ 5 s” (F8, F9). The room has no playback of its own, so the video plays by itself, with its own
 * sound, from its start; “Tempo” and “Ton hören von” rest and say that they are set in the room “Transkription”. A
 * click on the picture plays or pauses. Mounted while it is shown; closing it ends the playback. A video that cannot
 * be played says so on the stage, with “Erneut laden” and, for a missing original, the way to “Originaldateien”.
 */
export function LargeMaterialVideo({ source, sessionView, onClose, onSearchOriginals }: LargeMaterialVideoProps) {
  const getMediaAddress = useMediaAddress();
  const [videoPlayback] = useState(createVideoElementPlayback);
  // The length the file itself reports once it is loaded; `null` until then: the buttons and the strip rest.
  const [loadedDurationMs, setLoadedDurationMs] = useState<number | null>(null);
  const [isUnplayable, setIsUnplayable] = useState(false);
  // Counts “Erneut laden”: the picture is mounted anew and loads its file once more.
  const [retryCount, setRetryCount] = useState(0);
  const video = useRef<HTMLVideoElement>(null);
  // Syncs the playback, which lives outside React, with the video element: it plays the one that is mounted, and lets
  // go of it (paused) when “Erneut laden” mounts another or the large view closes.
  useEffect(() => (video.current ? videoPlayback.attach(video.current) : undefined), [videoPlayback, retryCount]);
  const canPlay = loadedDurationMs !== null && !isUnplayable;
  useCommand(MATERIAL_COMMANDS.toggleLargeVideoPlayback, videoPlayback.togglePlayback, canPlay);
  useCommand(MATERIAL_COMMANDS.skipLargeVideoBack, () => videoPlayback.skipBy(-PLAYBACK_KEY_SKIP_DURATION_MS), canPlay);
  useCommand(
    MATERIAL_COMMANDS.skipLargeVideoForward,
    () => videoPlayback.skipBy(PLAYBACK_KEY_SKIP_DURATION_MS),
    canPlay,
  );
  return (
    <LargeVideoLightbox
      open
      onClose={onClose}
      source={source}
      sessionView={sessionView}
      playback={videoPlayback}
      playbackCommands={PLAYBACK_COMMANDS}
      recordingDurationMs={loadedDurationMs ?? source.durationMs ?? 0}
      canPlay={canPlay}
      isUnplayable={isUnplayable}
      onRetry={() => {
        setIsUnplayable(false);
        setLoadedDurationMs(null);
        setRetryCount((countBefore) => countBefore + 1);
      }}
      onSearchOriginals={onSearchOriginals}
    >
      {/* eslint-disable-next-line jsx-a11y/media-has-caption, jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- field recordings have no captions; the click is a shortcut for the pointer, the keyboard has “Abspielen” below it and the space bar */}
      <video
        key={retryCount}
        ref={video}
        src={getMediaAddress(source.id)}
        preload="metadata"
        playsInline
        onLoadedMetadata={(event) => setLoadedDurationMs(getDurationMs(event.currentTarget, source))}
        onError={() => setIsUnplayable(true)}
        onClick={videoPlayback.togglePlayback}
      />
    </LargeVideoLightbox>
  );
}

/**
 * The length of a loaded video in whole ms: what the file itself reports, or, where it reports none (a stream without
 * an end), what the project noted when it collected the file.
 */
function getDurationMs(videoElement: HTMLVideoElement, source: Pick<SourceView, "durationMs">): number {
  return Number.isFinite(videoElement.duration)
    ? Math.round(videoElement.duration * SECOND_DURATION_MS)
    : (source.durationMs ?? 0);
}
