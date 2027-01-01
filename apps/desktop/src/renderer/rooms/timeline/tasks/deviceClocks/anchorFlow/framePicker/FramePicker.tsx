import type { SourceKind } from "@feldspur/core";
import { useEffect, useState } from "react";
import { SECOND_DURATION_MS } from "@feldspur/core/time";
import type { SourceView } from "../../../../../../../shared/api/index.ts";
import { SOURCE_KIND_ICON, playback, useMediaAddress, usePlayback } from "../../../../../../platform/index.ts";
import { Icon } from "../../../../../../ui/index.ts";
import { setPlayerTime } from "../../stereoPairCheck/index.ts";
import { MediaScrubber } from "./MediaScrubber.tsx";
import { usePlayerVolume } from "../../../../playback/index.ts";
import { isRecording } from "../../../../../../model/index.ts";
import styles from "./FramePicker.module.css";

/** Properties of `FramePicker`. */
export interface FramePickerProps {
  /** The file in which the point is searched. */
  source: SourceView;
  /** The point in the file, from its start; a photo stays at 0. */
  atMediaMs: number;
  /** Called as the point moves: by the slider, the step buttons, or while the recording plays. */
  onChange: (atMediaMs: number) => void;
  /** The shared playback plays this recording: “Abspielen” above the axis and the space bar start and stop it. */
  isPlayedByPlayback: boolean;
  /** Called as this recording's controls are used: from then on the shared playback plays it. */
  onClaimPlayback: () => void;
}

/**
 * A file in which a point is picked: a photo shows itself and has only the one point; a recording shows its picture
 * (sound alone shows a sign for it) above a `MediaScrubber`, and the point is its current position. The file's short
 * name and file name are shown in a corner. Give it `key` by the file: a new player for each.
 *
 * A recording plays through the shared playback, as in fine alignment: while it is the one the shared playback plays
 * (`isPlayedByPlayback`), it sounds while the playback runs, so “Abspielen” above the axis and the space bar play and
 * stop it. Its own play button and the slider (while nothing plays) make it that recording (`onClaimPlayback`).
 */
export function FramePicker(props: FramePickerProps) {
  if (!isRecording(props.source)) return <PhotoFrame source={props.source} />;
  return <RecordingFramePicker {...props} />;
}

/** A photo in “Anker setzen”: the picture itself, with its names in a corner. */
function PhotoFrame({ source }: { source: SourceView }) {
  const getMediaAddress = useMediaAddress();
  return (
    <figure className={styles.framePicker}>
      {source.previewable ? (
        <img className={styles.picture} src={getMediaAddress(source.id)} alt="" />
      ) : (
        <NoPicture sourceKind={source.sourceKind} />
      )}
      <Caption source={source} />
    </figure>
  );
}

/** A recording in which a point is searched, playing through the shared playback (see `FramePicker`). */
function RecordingFramePicker(props: FramePickerProps) {
  const { source, atMediaMs, onChange, isPlayedByPlayback, onClaimPlayback } = props;
  const getMediaAddress = useMediaAddress();
  const [player, setPlayer] = useState<HTMLMediaElement | null>(null);
  const isPlaybackPlaying = usePlayback((state) => state.playing);
  const isPlaying = isPlayedByPlayback && isPlaybackPlaying;
  // Syncs the media element with the shared playback: it plays and stops with it.
  useEffect(() => {
    if (!player) return;
    // A file that cannot be played stops the shared playback, so the buttons do not claim it plays.
    if (isPlaying) void player.play().catch(() => playback.pause());
    else player.pause();
  }, [player, isPlaying]);
  usePlayerVolume(player, source);
  const playerProps = {
    ref: setPlayer,
    src: getMediaAddress(source.id),
    // Only a player loaded this way can be given its volume (`usePlayerVolume`).
    crossOrigin: "anonymous",
    preload: "auto",
    // The player opens at the point the caller starts with.
    onLoadedMetadata: (event: { currentTarget: HTMLMediaElement }) => {
      event.currentTarget.currentTime = atMediaMs / SECOND_DURATION_MS;
    },
    onTimeUpdate: (event: { currentTarget: HTMLMediaElement }) => {
      if (!event.currentTarget.paused) onChange(event.currentTarget.currentTime * SECOND_DURATION_MS);
    },
    // At the end of the recording the playback stops with it.
    onEnded: () => playback.pause(),
  } as const;
  const seek = (nextAtMediaMs: number) => {
    // Searching a point while nothing plays makes this the recording the space bar plays next; while the other pane
    // plays, it keeps playing.
    if (!isPlaybackPlaying) onClaimPlayback();
    if (player) setPlayerTime(player, nextAtMediaMs);
    onChange(nextAtMediaMs);
  };
  const togglePlayback = () => {
    onClaimPlayback();
    if (isPlaying) playback.pause();
    else playback.play();
  };
  return (
    <div className={styles.withScrubber}>
      <figure className={styles.framePicker}>
        {source.sourceKind === "video" ? (
          <video {...playerProps} className={styles.picture} playsInline />
        ) : (
          <>
            <audio {...playerProps} />
            <NoPicture sourceKind={source.sourceKind} />
          </>
        )}
        <Caption source={source} />
      </figure>
      <MediaScrubber
        recordingLabel={source.label}
        isVideo={source.sourceKind === "video"}
        durationMs={source.durationMs ?? 0}
        atMediaMs={atMediaMs}
        isPlaying={isPlaying}
        onSeek={seek}
        onTogglePlayback={togglePlayback}
      />
    </div>
  );
}

/** The frame of a file that has no picture to show: the sign of its kind. */
function NoPicture({ sourceKind }: { sourceKind: SourceKind }) {
  return (
    <span className={styles.noPicture}>
      <Icon name={SOURCE_KIND_ICON[sourceKind]} />
    </span>
  );
}

/** The short name and the file name in the lower corner of the picture. */
function Caption({ source }: { source: SourceView }) {
  return (
    <figcaption className={styles.caption}>
      {source.label} · {isRecording(source) ? source.deviceLabel : source.fileName}
    </figcaption>
  );
}
