import { SECOND_DURATION_MS } from "@feldspur/core/time";
import { Trans } from "@lingui/react/macro";
import { useEffect, useRef } from "react";
import type { SourceView } from "../../../../shared/api.ts";
import { useMediaAddress } from "../../../platform/index.ts";
import { keepSilentVideoInStep, LightboxFileTitle } from "../../../session/index.ts";
import { CommandButton, Lightbox } from "../../../ui/index.ts";
import { TRANSCRIPTION_COMMANDS } from "../commands.ts";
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
  /**
   * Its player, which the large picture follows and which the room's commands start, stop and move
   * (`usePlaybackCommands`).
   */
  player: RecordingPlayer;
}

/** The room's commands whose keys apply while the video is shown large. */
const COMMANDS_IN_LARGE_VIDEO = [
  TRANSCRIPTION_COMMANDS.togglePlayback,
  TRANSCRIPTION_COMMANDS.skipBack,
  TRANSCRIPTION_COMMANDS.skipForward,
  TRANSCRIPTION_COMMANDS.slowDown,
  TRANSCRIPTION_COMMANDS.speedUp,
];

/**
 * The video of the open recording shown large (“Groß ansehen”), in the same `Lightbox` as on the time axis: the picture
 * as large as the window allows, in step with the room's player, with “Abspielen” or “Anhalten” in the heading and the
 * keys of the room for playing, skipping and the tempo, besides the space bar. The large picture is silent; the sound
 * goes on coming from the player of the playback column, at its tempo and with the sound chosen there. Esc, the cross
 * or a click beside the picture close it, and the playback goes on as it was.
 */
export function LargeRecordingVideo({ open, onClose, source, player }: LargeRecordingVideoProps) {
  return (
    <Lightbox
      open={open}
      onClose={onClose}
      // Only while it is open: closed, the heading is still in the page, and its button would follow the player unseen.
      controls={open ? <LargeVideoPlaybackButton player={player} /> : undefined}
      commandsInLightbox={COMMANDS_IN_LARGE_VIDEO}
      title={<LightboxFileTitle source={source} />}
    >
      <VideoFollowingPlayer source={source} player={player} />
    </Lightbox>
  );
}

/** “Abspielen” in the heading of the large video, “Anhalten” while it plays: starts and stops the room's player. */
function LargeVideoPlaybackButton({ player }: { player: RecordingPlayer }) {
  const isPlaying = useRecordingPlayerValue(player, (snapshot) => snapshot.isPlaying);
  return (
    <CommandButton size="sm" command={TRANSCRIPTION_COMMANDS.togglePlayback} icon={isPlaying ? "pause" : "play"}>
      {isPlaying ? (
        <Trans comment="Button above the video shown large in the room “Transkription” while the recording plays: pauses it">
          Anhalten
        </Trans>
      ) : (
        <Trans comment="Button above the video shown large in the room “Transkription”: plays the open recording">
          Abspielen
        </Trans>
      )}
    </CommandButton>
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
      const { positionMediaMs, isPlaying, isWarmingUp, playbackRate } = player.getSnapshot();
      keepSilentVideoInStep(element, {
        positionMediaSeconds: positionMediaMs / SECOND_DURATION_MS,
        isPlaying: isPlaying && !isWarmingUp,
        playbackRate,
      });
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
