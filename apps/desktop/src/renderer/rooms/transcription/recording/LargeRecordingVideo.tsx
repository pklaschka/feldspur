import { SECOND_DURATION_MS } from "@feldspur/core/time";
import { Trans } from "@lingui/react/macro";
import { useEffect, useRef, type KeyboardEvent } from "react";
import type { SourceView } from "../../../../shared/api.ts";
import { useMediaAddress } from "../../../platform/index.ts";
import { Button, Lightbox } from "../../../ui/index.ts";
import type { RecordingPlayer } from "./recordingPlayer.ts";
import { useRecordingPlayerValue } from "./useRecordingPlayerValue.ts";
import styles from "./LargeRecordingVideo.module.css";

/** Properties of `LargeRecordingVideo`. */
export interface LargeRecordingVideoProps {
  /** Whether the video is shown large. The caller holds this and sets it to false in `onClose`. */
  open: boolean;
  onClose: () => void;
  /** The open recording, a video. */
  source: SourceView;
  /** Its player, which the large picture follows and which “Abspielen” and the space bar start and stop. */
  player: RecordingPlayer;
}

/** A control that Space presses; within the lightbox these are its buttons. */
const SPACE_PRESSED_CONTROL_SELECTOR = "button";

/** A picture further than this from the player's point is set anew; below it, the eye does not notice. */
const MAX_DRIFT_SECONDS = 0.25;

/**
 * The video of the open recording shown large (“Groß ansehen”), in the same `Lightbox` as on the time axis: the picture
 * as large as the window allows, in step with the room's player, with “Abspielen” or “Anhalten” in the heading and the
 * space bar doing the same, as in the lightbox of the time axis. The large picture is silent; the sound goes on coming
 * from the player of the playback column, at its tempo and with the sound chosen there. Esc, the cross or a click
 * beside the picture close it, and the playback goes on as it was.
 */
export function LargeRecordingVideo({ open, onClose, source, player }: LargeRecordingVideoProps) {
  const { label: fileLabel, fileName } = source;
  const togglePlaybackOnSpaceKeyDown = (event: KeyboardEvent<HTMLDialogElement>) => {
    const hasModifier = event.ctrlKey || event.metaKey || event.altKey || event.shiftKey;
    if (event.key !== " " || hasModifier || event.repeat || event.defaultPrevented) return;
    // A focused button keeps Space: the cross closes, “Abspielen” plays.
    if ((event.target as HTMLElement).closest(SPACE_PRESSED_CONTROL_SELECTOR)) return;
    event.preventDefault();
    player.togglePlayback();
  };
  return (
    <Lightbox
      open={open}
      onClose={onClose}
      // Only while it is open: closed, the heading is still in the page, and its button would follow the player unseen.
      controls={open ? <LargeVideoPlaybackButton player={player} /> : undefined}
      onKeyDown={togglePlaybackOnSpaceKeyDown}
      title={
        <Trans comment="Heading of the video of the open recording shown large in the room “Transkription”: its short label like V-02 and its file name">
          {fileLabel} · {fileName}
        </Trans>
      }
    >
      <VideoFollowingPlayer source={source} player={player} />
    </Lightbox>
  );
}

/** “Abspielen” in the heading of the large video, “Anhalten” while it plays: starts and stops the room's player. */
function LargeVideoPlaybackButton({ player }: { player: RecordingPlayer }) {
  const isPlaying = useRecordingPlayerValue(player, (snapshot) => snapshot.isPlaying);
  const isReady = useRecordingPlayerValue(player, (snapshot) => snapshot.status === "ready");
  return (
    <Button size="sm" icon={isPlaying ? "pause" : "play"} disabled={!isReady} onClick={player.togglePlayback}>
      {isPlaying ? (
        <Trans comment="Button above the video shown large in the room “Transkription” while the recording plays: pauses it">
          Anhalten
        </Trans>
      ) : (
        <Trans comment="Button above the video shown large in the room “Transkription”: plays the open recording">
          Abspielen
        </Trans>
      )}
    </Button>
  );
}

/**
 * The silent second picture of the recording: it stands at the player's point, runs along while the player plays, at
 * its tempo. Without controls of its own; a click plays or pauses like a click on the small picture.
 */
function VideoFollowingPlayer({ source, player }: Pick<LargeRecordingVideoProps, "source" | "player">) {
  const getMediaAddress = useMediaAddress();
  const video = useRef<HTMLVideoElement>(null);
  // Syncs the large video element with the room's player: its point, its tempo and whether it plays, now and at every
  // report of the player.
  useEffect(() => {
    const element = video.current;
    if (!element) return;
    const followPlayer = () => {
      const { positionMediaMs, isPlaying, playbackRate } = player.getSnapshot();
      const targetSeconds = positionMediaMs / SECOND_DURATION_MS;
      if (element.playbackRate !== playbackRate) element.playbackRate = playbackRate;
      if (Math.abs(element.currentTime - targetSeconds) > MAX_DRIFT_SECONDS) element.currentTime = targetSeconds;
      if (!isPlaying) {
        if (!element.paused) element.pause();
        return;
      }
      // A picture that cannot play stays on its frame; the playback column says why. One that ended stays on its last
      // frame: `play()` would start it over.
      if (element.paused && !element.ended) element.play().catch(() => {});
    };
    followPlayer();
    const stopFollowing = player.subscribe(followPlayer);
    return () => {
      stopFollowing();
      element.pause();
    };
  }, [player]);
  return (
    // eslint-disable-next-line jsx-a11y/media-has-caption, jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- field recordings have no captions; the click is a shortcut for the pointer, the keyboard has “Abspielen” in the heading and the space bar
    <video
      ref={video}
      className={styles.largeRecordingVideo}
      src={getMediaAddress(source.id)}
      preload="auto"
      muted
      playsInline
      onClick={player.togglePlayback}
    />
  );
}
