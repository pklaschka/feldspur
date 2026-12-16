import { useState } from "react";
import type { SourceView } from "../../../shared/api.ts";
import { useMediaAddress } from "../../platform/index.ts";
import { Icon } from "../../ui/index.ts";
import { isRecording } from "./anchorPoints.ts";
import { setPlayerTime } from "./stereoPair.ts";
import { MediaScrubber } from "./MediaScrubber.tsx";
import styles from "./FramePicker.module.css";

/** Properties of `FramePicker`. */
export interface FramePickerProps {
  /** The file in which the point is searched. */
  source: SourceView;
  /** The point in the file, from its start; a photo stays at 0. */
  atMediaMs: number;
  /** Called as the point moves: by the slider, the step buttons, or while the recording plays. */
  onChange: (atMediaMs: number) => void;
}

/**
 * A file in which a point is picked: a photo shows itself and has only the one point; a recording shows its picture
 * (sound alone shows a sign for it) above a `MediaScrubber`, and the point is where it stands. The file's short name
 * and file name stand in a corner. Give it `key` by the file: a new player for each.
 */
export function FramePicker({ source, atMediaMs, onChange }: FramePickerProps) {
  const getMediaAddress = useMediaAddress();
  const [player, setPlayer] = useState<HTMLMediaElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const mediaAddress = getMediaAddress(source.id);
  if (!isRecording(source)) {
    return (
      <figure className={styles.framePicker}>
        {source.previewable ? (
          <img className={styles.picture} src={mediaAddress} alt="" />
        ) : (
          <NoPicture icon="camera" />
        )}
        <Caption source={source} />
      </figure>
    );
  }
  const playerProps = {
    ref: setPlayer,
    src: mediaAddress,
    preload: "auto",
    // The player opens at the point the caller starts with.
    onLoadedMetadata: (event: { currentTarget: HTMLMediaElement }) => {
      event.currentTarget.currentTime = atMediaMs / 1000;
    },
    onTimeUpdate: (event: { currentTarget: HTMLMediaElement }) => {
      if (!event.currentTarget.paused) onChange(event.currentTarget.currentTime * 1000);
    },
    onPlay: () => setIsPlaying(true),
    onPause: () => setIsPlaying(false),
  } as const;
  const seek = (nextAtMediaMs: number) => {
    if (player) setPlayerTime(player, nextAtMediaMs);
    onChange(nextAtMediaMs);
  };
  return (
    <div className={styles.withScrubber}>
      <figure className={styles.framePicker}>
        {source.kind === "video" ? (
          <video {...playerProps} className={styles.picture} playsInline />
        ) : (
          <>
            <audio {...playerProps} />
            <NoPicture icon="mic" />
          </>
        )}
        <Caption source={source} />
      </figure>
      <MediaScrubber
        recordingLabel={source.label}
        isVideo={source.kind === "video"}
        durationMs={source.durationMs ?? 0}
        atMediaMs={atMediaMs}
        isPlaying={isPlaying}
        onSeek={seek}
        onTogglePlayback={() => (player?.paused ? void player.play().catch(() => undefined) : player?.pause())}
      />
    </div>
  );
}

/** The frame of a file that has no picture to show: a sign for what it is. */
function NoPicture({ icon }: { icon: "camera" | "mic" }) {
  return (
    <span className={styles.noPicture}>
      <Icon name={icon} />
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
