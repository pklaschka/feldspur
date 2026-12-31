/**
 * The lightbox (“Groß ansehen”) of a video, the same in the rooms “Zeitachse”, “Transkription” and “Material”: the
 * picture on the stage, below it the seek bar of the recording and the controls of its playback.
 */
import { formatDuration, SECOND_DURATION_MS, toPlainTimeString } from "@feldspur/core/time";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Trans } from "@lingui/react/macro";
import { useEffect, type ComponentProps, type KeyboardEvent, type ReactNode } from "react";
import type { SessionView, SourceView } from "../../../shared/api/index.ts";
import { PLAYBACK_KEYS } from "../../../shared/playback-keys.ts";
import { useCommandInfo, useKeyLabelParts, type Command } from "../../commands/index.ts";
import { getEnvelopesQuery, invalidateSessionView, usePlatform } from "../../platform/index.ts";
import { Button, Kbd, LightboxKeyHints, LightboxTrouble, setTroubleDisplayNameOnHalloween } from "../../ui/index.ts";
import { FileLightbox } from "../FileLightbox.tsx";
import {
  useIsVideoLightboxPlaying,
  useVideoLightboxPositionMediaSeconds,
  type VideoLightboxPlayback,
} from "./videoLightboxPlayback.ts";
import { useVideoLightboxTrouble, type VideoLightboxLoadState } from "./videoLightboxTrouble.ts";
import { RecordingSeekBar } from "./RecordingSeekBar.tsx";
import { getTranscriptLinesOfRecording } from "./recordingSeekBarTranscriptLines.ts";
import { RestingAudioSourceChoice, RestingPlaybackRate } from "./RestingVideoControls.tsx";
import { getPlainDateTimeMsAtMediaMs } from "../../model/index.ts";
import styles from "./VideoLightbox.module.css";

/** Properties of `VideoLightbox`. */
export interface VideoLightboxProps {
  /** Whether the video is in the lightbox. The caller holds this and sets it to false in `onClose`. */
  open: boolean;
  onClose: () => void;
  /** The recording, a video. */
  source: SourceView;
  /**
   * The session it belongs to: says whether its sound has been analysed, and so drawn into the seek bar, and holds the
   * recording's transcript lines, which the seek bar marks with a stroke each.
   */
  sessionView: Pick<SessionView, "session" | "analyzedCount" | "transcriptLines">;
  /** The room's playback of this recording, which the seek bar and the readout follow and the seek bar moves. */
  playback: VideoLightboxPlayback;
  /** What the buttons and their keys do; the room attaches it to the commands (`useCommand`). */
  playbackCommands: VideoLightboxPlaybackCommands;
  /** Further commands of the room whose keys apply while the video is shown, such as those for the tempo. */
  furtherCommands?: readonly Command[];
  /** Length of the recording in ms. */
  recordingDurationMs: number;
  /**
   * Whether the playback can play at the moment; while not (the media element loads, the video has no place on the time
   * axis), the buttons, the keys and the seek bar rest.
   */
  canPlay: boolean;
  /**
   * How far the media element is. While it is “unplayable”, the stage says so in the place of the picture, with “Erneut
   * laden” and, for a missing original, “Originale suchen…”; seek bar and buttons are gone. They come back once it is
   * “ready”: a video loaded once more stays behind the sentence until then.
   */
  videoLoadState: VideoLightboxLoadState;
  /**
   * Tries a video that cannot be played once more (“Erneut laden”): the room sets the media element to “loading”, which
   * mounts `children` anew.
   */
  onRetry: () => void;
  /**
   * The room's own control after “+ 5 s”: the menu of the tempo, where the room's playback has one (`null` while the
   * room draws none, as for a closed lightbox). Left out, “Tempo 1,0×” stands there resting and says that the tempo is
   * set in the room “Transkription”.
   */
  playbackRateControl?: ReactNode;
  /**
   * The room's own control before the keys: the choice of whose sound is heard (“Ton hören von”, an
   * `AudioSourceSelect`; `null` while the room draws none, as for a closed lightbox). Left out, the choice stands
   * there resting, like the tempo: for a room whose video plays its own sound and nothing else.
   */
  audioSourceControl?: ReactNode;
  /** Leads to where missing originals are looked for; with it, a video whose original is missing offers the way. */
  onSearchOriginals?: () => void;
  /** The `<video>` itself, which the caller keeps in step with its playback; not mounted while it cannot be played. */
  children: ReactNode;
}

/** The room's commands behind the three buttons; they carry the keys of `PLAYBACK_KEYS`. */
interface VideoLightboxPlaybackCommands {
  /** “Abspielen”, “Anhalten”. */
  togglePlayback: Command;
  /** “− 5 s”. */
  skipBack: Command;
  /** “+ 5 s”. */
  skipForward: Command;
}

/** The commands of a video lightbox whose playback rests: none, so their keys rest as well. */
const NO_COMMANDS: readonly Command[] = [];

/** The entries of an open choice (“Ton hören von”): while the focus is on one, the keys are the choice's. */
const OPEN_CHOICE_ENTRY_SELECTOR = "option";

setTroubleDisplayNameOnHalloween(UnplayableVideoTrouble);

/**
 * The lightbox of a video: the top line of the file, the picture as large as the room allows, below it the seek bar of
 * the recording (`RecordingSeekBar`: times of day, the bar with its sound, the playhead where the playback stands; a
 * press or drag in it seeks), then “Abspielen” (the main button, “Anhalten” while it plays; F4 or the space bar),
 * “− 5 s” (F8, also F3), “+ 5 s” (F9, also F5), the tempo, the time of day and the point in words (“10:41:34 Uhr ·
 * Stelle 8:22 von 14:10”), the choice of sound, and the keys. The tempo is the room's own control in the room
 * “Transkription”, the choice of sound in “Transkription” and “Zeitachse”; where a room has none, they stand there
 * resting and say so (`RestingVideoControls.tsx`). Buttons and keys run the room's commands (`playbackCommands`), whose
 * keys go through although a dialog is open (`commandsInLightbox`); a focused control that uses the space bar keeps it,
 * and so do an open menu and an open choice with all keys. Esc closes. A video that cannot be played says so on the
 * stage instead (`videoLoadState`), with “Erneut laden” and, when its original is missing, why and “Originale suchen…”;
 * its keys rest. Whether the originals are at their place is read anew whenever it opens.
 */
export function VideoLightbox(props: VideoLightboxProps) {
  const { source, playbackCommands, furtherCommands } = props;
  const trouble = useVideoLightboxTrouble(props.open, props.videoLoadState, source.file === "missing");
  const refreshOriginalStates = useRefreshOriginalStates(
    props.sessionView.session.id,
    props.open,
    props.videoLoadState === "unplayable",
  );
  const retry = () => {
    refreshOriginalStates();
    props.onRetry();
  };
  const commandsInLightbox =
    props.canPlay && trouble === null
      ? [
          playbackCommands.togglePlayback,
          playbackCommands.skipBack,
          playbackCommands.skipForward,
          ...(furtherCommands ?? []),
        ]
      : NO_COMMANDS;
  return (
    <FileLightbox
      open={props.open}
      onClose={props.onClose}
      source={source}
      commandsInLightbox={commandsInLightbox}
      onKeyDown={keepKeyInOpenChoice}
      footer={<VideoLightboxFooter {...props} isInTrouble={trouble !== null} />}
    >
      {trouble !== null && (
        <UnplayableVideoTrouble
          {...trouble}
          recordingLabel={source.label}
          onRetry={retry}
          onSearchOriginals={props.onSearchOriginals}
        />
      )}
      {props.videoLoadState !== "unplayable" && props.children}
    </FileLightbox>
  );
}

/**
 * Below the video: the seek bar of the recording and the row of its controls. A video that cannot be played has neither;
 * the keys alone stay.
 */
function VideoLightboxFooter(props: VideoLightboxProps & { isInTrouble: boolean }) {
  const { playback, playbackCommands, canPlay } = props;
  return props.isInTrouble ? (
    <div className={styles.keysOnly}>
      <LightboxKeyHints />
    </div>
  ) : (
    <div className={styles.videoLightbox}>
      <SessionRecordingSeekBar {...props} />
      {/* plain: the row of the controls; what the room adds to it is a control of its own, not text */}
      <div className={styles.controls}>
        <VideoLightboxPlaybackButton playback={playback} command={playbackCommands.togglePlayback} canPlay={canPlay} />
        <PlaybackCommandButton command={playbackCommands.skipBack} keys={PLAYBACK_KEYS.skipBack} canPlay={canPlay}>
          <Trans comment="Button below a video in the lightbox: moves the playback five seconds back">− 5 s</Trans>
        </PlaybackCommandButton>
        <PlaybackCommandButton
          command={playbackCommands.skipForward}
          keys={PLAYBACK_KEYS.skipForward}
          canPlay={canPlay}
        >
          <Trans comment="Button below a video in the lightbox: moves the playback five seconds on">+ 5 s</Trans>
        </PlaybackCommandButton>
        {props.playbackRateControl === undefined ? (
          <RestingPlaybackRate className={styles.control} />
        ) : (
          props.playbackRateControl
        )}
        <PlaybackReadout
          source={props.source}
          playback={props.playback}
          recordingDurationMs={props.recordingDurationMs}
        />
        {/* plain: the end of the row; the room's choice of sound is a control of its own, not text */}
        <div className={styles.controlsEnd}>
          {props.audioSourceControl === undefined ? <RestingAudioSourceChoice /> : props.audioSourceControl}
          <LightboxKeyHints />
        </div>
      </div>
    </div>
  );
}

/** The seek bar of the recording with the envelope the audio analysis has measured for it, if it has. */
function SessionRecordingSeekBar(props: VideoLightboxProps) {
  const { source, sessionView } = props;
  const platform = usePlatform();
  const envelopes = useQuery(getEnvelopesQuery(platform, sessionView.session.id, sessionView.analyzedCount ?? 0)).data;
  return (
    <RecordingSeekBar
      playback={props.playback}
      canSeek={props.canPlay}
      recordingDurationMs={props.recordingDurationMs}
      startPlainDateTimeMs={source.startPlainDateTimeMs}
      sourceKind={source.sourceKind}
      loudnessValues={envelopes?.[source.id]?.loudnessValues ?? null}
      transcriptLines={getTranscriptLinesOfRecording(sessionView.transcriptLines, source.id)}
    />
  );
}

/** “Abspielen”, the main button of the video lightbox, “Anhalten” while it plays; the space bar does the same. */
function VideoLightboxPlaybackButton(props: { playback: VideoLightboxPlayback; command: Command; canPlay: boolean }) {
  const isPlaying = useIsVideoLightboxPlaying(props.playback);
  return (
    <PlaybackCommandButton
      command={props.command}
      keys={PLAYBACK_KEYS.togglePlayback}
      canPlay={props.canPlay}
      variant="primary"
      icon={isPlaying ? "pause" : "play"}
    >
      {isPlaying ? (
        <Trans comment="Main button below a video in the lightbox while it plays: pauses it">Anhalten</Trans>
      ) : (
        <Trans comment="Main button below a video in the lightbox: plays it">Abspielen</Trans>
      )}
    </PlaybackCommandButton>
  );
}

/**
 * A button of the video lightbox that runs a command of the room and names its function key on itself. Not a
 * `CommandButton`, which names the command's first key: on the time axis that is the space bar, and here F4, F8 and F9
 * stand side by side in both rooms.
 *
 * @param props.keys The command's keys from `PLAYBACK_KEYS`; the first is the one printed on the button.
 * @param props.canPlay Whether the playback can play at the moment; the button rests while it cannot.
 */
function PlaybackCommandButton(
  props: Pick<ComponentProps<typeof Button>, "variant" | "icon" | "children"> & {
    command: Command;
    keys: readonly [string, ...string[]];
    canPlay: boolean;
  },
) {
  const { command, keys, canPlay, children, ...buttonProps } = props;
  const commandInfo = useCommandInfo(command);
  const keyLabelParts = useKeyLabelParts(keys[0]);
  return (
    <Button
      {...buttonProps}
      className={styles.control}
      disabled={!canPlay || !commandInfo.active}
      aria-keyshortcuts={keys.join(" ")}
      onClick={commandInfo.run}
    >
      {children}
      <Kbd className={props.variant === "primary" ? styles.keyOnAccent : undefined} keys={keyLabelParts} />
    </Button>
  );
}

/**
 * Where the playback stands, in words: the time of day, large, and the point in the file with the recording's length
 * (“10:41:34 Uhr · Stelle 8:22 von 14:10”); for a recording without a place on the time axis the point alone. Draws
 * itself anew once a second at most.
 */
function PlaybackReadout(props: {
  source: Pick<SourceView, "startPlainDateTimeMs">;
  playback: VideoLightboxPlayback;
  recordingDurationMs: number;
}) {
  const positionMediaSeconds = useVideoLightboxPositionMediaSeconds(props.playback);
  const positionMediaMs = positionMediaSeconds * SECOND_DURATION_MS;
  const positionText = formatDuration(positionMediaMs);
  const durationText = formatDuration(props.recordingDurationMs);
  const plainDateTimeMs = getPlainDateTimeMsAtMediaMs(props.source, positionMediaMs);
  const plainTimeString = plainDateTimeMs === null ? null : toPlainTimeString(plainDateTimeMs);
  return (
    <p className={styles.readout}>
      {plainTimeString !== null && (
        <strong className={styles.plainTime}>
          <Trans comment="Below a video in the lightbox: the time of day at the point the playback stands at; {plainTimeString}: like 10:41:34">
            <time dateTime={plainTimeString}>{plainTimeString}</time> Uhr
          </Trans>
        </strong>
      )}
      <small className={styles.position}>
        <Trans comment="Below a video in the lightbox, after the time of day: {positionText}: where the playback stands in the file, like 8:22; {durationText}: length of the recording, like 14:10">
          Stelle {positionText} von {durationText}
        </Trans>
      </small>
    </p>
  );
}

/**
 * On the stage in the place of a video that cannot be played: the sentence that names the recording, “Erneut laden”,
 * and for a file whose original is not at its place the reason and “Originale suchen…”. Why a file that is there does
 * not play (its format) the app does not know, so it does not say.
 */
function UnplayableVideoTrouble(props: {
  recordingLabel: string;
  isOriginalMissing: boolean;
  isRetrying: boolean;
  onRetry: () => void;
  onSearchOriginals: (() => void) | undefined;
}) {
  const { recordingLabel, isOriginalMissing } = props;
  return (
    <LightboxTrouble
      isRetrying={props.isRetrying}
      heading={
        <Trans comment="In the place of a video in the lightbox that cannot be played; {recordingLabel}: short name of the recording, such as V-03">
          {recordingLabel} lässt sich nicht abspielen.
        </Trans>
      }
      actions={
        <>
          {isOriginalMissing && props.onSearchOriginals && (
            <Button onClick={props.onSearchOriginals}>
              <Trans comment="Button in the place of a video in the lightbox whose original file is missing: leads to the page “Originaldateien”, where missing originals are looked for">
                Originale suchen…
              </Trans>
            </Button>
          )}
          <Button onClick={props.onRetry}>
            <Trans comment="Button at the sentence that a video in the lightbox cannot be played: loads it once more">
              Erneut laden
            </Trans>
          </Button>
        </>
      }
    >
      {isOriginalMissing ? (
        <Trans comment="Below the sentence that a video in the lightbox cannot be played, when its original file is not at its place">
          Feldspur findet das Original nicht. Im Projekt ist nichts verloren; oft ist nur die Festplatte nicht
          angeschlossen.
        </Trans>
      ) : undefined}
    </LightboxTrouble>
  );
}

/**
 * Has the project look at its originals again when a video is in the lightbox, and when it turns out that it cannot be
 * played. Whether an original is at its place is known from when the session was last read; a folder renamed since then
 * shows only now, and with the fresh state the stage says why and offers “Originale suchen…”.
 *
 * @returns The function that has it look once more, for “Erneut laden”: the drive may be back by then.
 */
function useRefreshOriginalStates(sessionId: string, isInLightbox: boolean, isUnplayable: boolean): () => void {
  const queryClient = useQueryClient();
  // Syncs the cached view of the session (read from the main process, outside React) with the disk: asked for again
  // when the video is in the lightbox.
  useEffect(() => {
    if (isInLightbox) invalidateSessionView(queryClient, sessionId);
  }, [queryClient, sessionId, isInLightbox]);
  const isShownUnplayable = isInLightbox && isUnplayable;
  // Syncs the same view with the disk each time the video fails while it is in the lightbox.
  useEffect(() => {
    if (isShownUnplayable) invalidateSessionView(queryClient, sessionId);
  }, [queryClient, sessionId, isShownUnplayable]);
  return () => invalidateSessionView(queryClient, sessionId);
}

/**
 * Keeps a key pressed on an entry of the open choice from the commands, which move and play otherwise: a `<select>`
 * whose list is open is no popover to the page, so the key binding (`commands/binding.ts`) does not wait behind it as
 * it does behind an open menu. The commands listen on the document, above the page.
 */
function keepKeyInOpenChoice(event: KeyboardEvent<HTMLDialogElement>): void {
  if ((event.target as HTMLElement).closest(OPEN_CHOICE_ENTRY_SELECTOR) !== null) event.stopPropagation();
}
