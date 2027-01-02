import { SECOND_DURATION_MS } from "@feldspur/core/time";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import type { SessionView, SourceView } from "../../../../shared/api/index.ts";
import { useMediaAddress } from "../../../platform/index.ts";
import {
  keepSilentVideoInStep,
  PlaybackActionSign,
  usePlaybackActionSign,
  VideoLightbox,
} from "../../../session/index.ts";
import { TRANSCRIPTION_COMMANDS } from "../commands.ts";
import { canTogglePlayback } from "../model/index.ts";
import { AudioSourceChoice } from "./AudioSourceChoice.tsx";
import { PlaybackRateMenu } from "./PlaybackRateMenu.tsx";
import { type RecordingPlayer, useRecordingPlayerValue } from "../recordingPlayer/index.ts";
import styles from "./RecordingVideoLightbox.module.css";

/** Properties of `RecordingVideoLightbox`. */
export interface RecordingVideoLightboxProps {
  /** Whether the video is in the lightbox. The caller holds this and sets it to false in `onClose`. */
  open: boolean;
  onClose: () => void;
  sessionView: SessionView;
  /** The open recording, a video. */
  source: SourceView;
  /**
   * Its player, which the video in the lightbox follows, which the seek bar moves and which the room's commands start, stop and
   * move (`usePlaybackCommands`).
   */
  player: RecordingPlayer;
}

/** The room's commands behind the buttons of the video lightbox. */
const TRANSCRIPTION_VIDEO_LIGHTBOX_PLAYBACK_COMMANDS = {
  togglePlayback: TRANSCRIPTION_COMMANDS.togglePlayback,
  skipBack: TRANSCRIPTION_COMMANDS.skipBack,
  skipForward: TRANSCRIPTION_COMMANDS.skipForward,
};

/** The room's commands for the tempo (F7, Shift + F7), whose keys apply in the video lightbox too. */
const PLAYBACK_RATE_COMMANDS = [TRANSCRIPTION_COMMANDS.slowDown, TRANSCRIPTION_COMMANDS.speedUp];

/**
 * The video of the open recording in the lightbox (“Groß ansehen”), in the same `VideoLightbox` as on the time axis:
 * the picture as large as the window allows, in step with the room's player, below it the recording's seek bar with a
 * stroke per transcript line and the controls of the room's playback: “Abspielen” or “Anhalten” (F4 or the space bar),
 * “− 5 s” and “+ 5 s” (F8, F9), “Tempo” (F7, Shift + F7) and “Ton hören von”. Buttons and keys run the room's commands.
 * The video in the lightbox is silent; the sound goes on coming from the player of the playback column, at its tempo and with
 * the sound chosen there. Esc or the cross close it, and the playback goes on as it was. A video that cannot be played,
 * or whose original is not at its place, says so on the stage, with “Erneut laden” and the way to “Originaldateien”.
 */
export function RecordingVideoLightbox({ open, onClose, sessionView, source, player }: RecordingVideoLightboxProps) {
  // A missing original is treated as unplayable: the room can find out about it while the video is in the lightbox
  // (when the view is reloaded).
  const videoLoadState = useRecordingPlayerValue(player, ({ status }) =>
    status === "missing" ? "unplayable" : status,
  );
  const navigate = useNavigate();
  const recordingDurationMs = useRecordingPlayerValue(player, (snapshot) => snapshot.recordingDurationMs);
  return (
    <VideoLightbox
      open={open}
      onClose={onClose}
      source={source}
      sessionView={sessionView}
      playback={player}
      playbackCommands={TRANSCRIPTION_VIDEO_LIGHTBOX_PLAYBACK_COMMANDS}
      furtherCommands={PLAYBACK_RATE_COMMANDS}
      recordingDurationMs={recordingDurationMs}
      canPlay={videoLoadState === "ready"}
      videoLoadState={videoLoadState}
      onRetry={player.reload}
      onSearchOriginals={() => void navigate({ to: "/project/originals" })}
      // Only while it is open: closed, the footer is not shown, and its controls would follow the player unseen.
      playbackRateControl={open ? <PlaybackRateMenu className={styles.control} player={player} /> : null}
      audioSourceControl={open ? <AudioSourceChoice sessionView={sessionView} source={source} player={player} /> : null}
    >
      <VideoFollowingPlayer source={source} player={player} />
    </VideoLightbox>
  );
}

/**
 * The silent second picture of the recording: it is at the player's point and plays along with the player, at its
 * tempo; while the player still waits for another recording's sound, it waits too. Without controls of its own; a click
 * plays or pauses like a click on the small picture, with the same sign.
 */
function VideoFollowingPlayer({ source, player }: Pick<RecordingVideoLightboxProps, "source" | "player">) {
  const getMediaAddress = useMediaAddress();
  const video = useRef<HTMLVideoElement>(null);
  const { shownSign, showSign, hideSign } = usePlaybackActionSign();
  const togglePlaybackOnClick = () => {
    const snapshot = player.getSnapshot();
    if (canTogglePlayback(snapshot)) showSign(snapshot.isPlaying ? "pause" : "play");
    player.togglePlayback();
  };
  // Syncs the `<video>` in the lightbox with the room's player: its point, its tempo and whether it plays, now and at every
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
    <>
      {/* eslint-disable-next-line jsx-a11y/media-has-caption, jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- field recordings have no captions; the click is a shortcut for the pointer, the keyboard has “Abspielen” below it and the space bar */}
      <video
        ref={video}
        className={styles.recordingVideoLightbox}
        src={getMediaAddress(source.id)}
        preload="auto"
        muted
        playsInline
        onClick={togglePlaybackOnClick}
      />
      <PlaybackActionSign shownSign={shownSign} onFaded={hideSign} />
    </>
  );
}
