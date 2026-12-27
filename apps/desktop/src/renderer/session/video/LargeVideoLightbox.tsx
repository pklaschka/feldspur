/**
 * The large view (“Groß ansehen”) of a video, the same in the rooms “Zeitachse” and “Transkription”: the picture on
 * the stage, below it the recording's strip of the time axis and the controls of its playback.
 */
import { formatDuration, SECOND_DURATION_MS, toMilliseconds, toPlainTimeString } from "@feldspur/core/time";
import { useQuery } from "@tanstack/react-query";
import { Trans } from "@lingui/react/macro";
import type { KeyboardEvent, ReactNode } from "react";
import type { SessionView, SourceView } from "../../../shared/api.ts";
import { getEnvelopesQuery, usePlatform } from "../../platform/index.ts";
import { Button, hasModifierKey, Kbd, LightboxKeyHints, LightboxTrouble } from "../../ui/index.ts";
import { FileLightbox } from "../FileLightbox.tsx";
import { isPlaybackSpaceKeyDown } from "../playbackSpaceKey.ts";
import { useIsLargeVideoPlaying, useLargeVideoPositionSeconds, type LargeVideoPlayback } from "./largeVideoPlayback.ts";
import { RecordingStrip } from "./RecordingStrip.tsx";
import styles from "./LargeVideoLightbox.module.css";

/** Properties of `LargeVideoLightbox`. */
export interface LargeVideoLightboxProps {
  /** Whether the video is shown large. The caller holds this and sets it to false in `onClose`. */
  open: boolean;
  onClose: () => void;
  /** The recording, a video. */
  source: SourceView;
  /** The session it belongs to: says whether its sound has been analysed, and so drawn into the strip. */
  sessionView: Pick<SessionView, "session" | "analyzedCount">;
  /** The room's playback of this recording, which the buttons, the keys and the strip drive. */
  playback: LargeVideoPlayback;
  /** Length of the recording in ms. */
  recordingDurationMs: number;
  /**
   * Whether the playback can play at the moment; while not (the medium loads, the video has no place on the time axis),
   * the buttons, the keys and the strip rest.
   */
  canPlay: boolean;
  /**
   * Whether the video cannot be played: the stage then says so in the place of the picture, and strip and buttons
   * are gone.
   */
  isUnplayable: boolean;
  /**
   * The points of the recording's transcript lines, in ms from the start of the file, where the room shows them:
   * strokes in the strip. Left out, the strip has none.
   */
  transcriptLineAtMediaMsList?: readonly number[];
  /** The room's own controls after “+ 5 s”: the menu of the tempo, where the room's playback has one. */
  playbackRateControl?: ReactNode;
  /** The room's own control before the keys: the choice of whose sound is heard (“Ton hören von”). */
  audioSourceChoice?: ReactNode;
  /** Leads to where missing originals are looked for; with it, a video whose original is missing offers the way. */
  onSearchOriginals?: () => void;
  /** The `<video>` itself, which the caller keeps in step with its playback. */
  children: ReactNode;
}

/** How far “− 5 s” and “+ 5 s” (F8, F9) move the playback, in ms. */
const SKIP_DURATION_MS = toMilliseconds({ seconds: 5 });

/** What the strip marks where the room shows no transcript lines. */
const NO_TRANSCRIPT_LINES: readonly number[] = [];

/** The ways a skip goes, each with how far it moves the playback, in ms. */
const SKIP_OFFSETS_MS = {
  back: -SKIP_DURATION_MS,
  forward: SKIP_DURATION_MS,
} as const;

/** One of the two ways a skip goes. */
type SkipWay = keyof typeof SKIP_OFFSETS_MS;

/**
 * The keys that skip, as `KeyboardEvent.key` names them, each with the way it goes. F8 and F9 are the ones the
 * buttons print; F3 and F5 do the same for hands that know them from the transcription program f4.
 */
const SKIP_KEYS = { F8: "back", F9: "forward", F3: "back", F5: "forward" } as const satisfies Record<string, SkipWay>;

/** The entries of an open menu (“Tempo”) or choice (“Ton hören von”): while the focus is on one, the keys are theirs. */
const OPEN_LIST_ENTRY_SELECTOR = '[role="menu"], option';

/** The key that plays and pauses beside the space bar, as `KeyboardEvent.key` names it: the one f4 uses. */
const PLAYBACK_KEY = "F4";

/**
 * The lightbox of a video: the top line of the file, the picture as large as the room allows, below it the strip of
 * the recording (`RecordingStrip`: times of day, the bar with its sound, the playhead where the playback stands; a press
 * or drag in it seeks), then “Abspielen” (the main button, “Anhalten” while it plays; the space bar or F4), “− 5 s” (F8,
 * also F3), “+ 5 s” (F9, also F5), the room's tempo menu, the time of day and the point in words (“10:41:34 Uhr · Stelle 8:22 von 14:10”),
 * the room's choice of sound, and the keys. The keys work wherever the focus is in the lightbox, since the commands'
 * keys wait behind a dialog; only an open menu or choice keeps them, and a focused control that uses the space bar. Esc closes. A video that cannot be played says so
 * on the stage instead (`isUnplayable`).
 */
export function LargeVideoLightbox(props: LargeVideoLightboxProps) {
  const { source, playback, recordingDurationMs, canPlay } = props;
  const skip = (skipWay: SkipWay) => {
    const targetMediaMs = playback.getSnapshot().positionMediaMs + SKIP_OFFSETS_MS[skipWay];
    playback.seek(Math.min(recordingDurationMs, Math.max(0, targetMediaMs)));
  };
  const drivePlaybackOnKeyDown = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (props.isUnplayable || !canPlay || isInOpenList(event)) return;
    if (isPlaybackSpaceKeyDown(event)) {
      event.preventDefault();
      playback.togglePlayback();
      return;
    }
    if (hasModifierKey(event) || event.defaultPrevented) return;
    if (event.key === PLAYBACK_KEY) {
      event.preventDefault();
      // Held down, it plays or pauses once.
      if (!event.repeat) playback.togglePlayback();
      return;
    }
    if (!isSkipKey(event.key)) return;
    event.preventDefault();
    skip(SKIP_KEYS[event.key]);
  };
  return (
    <FileLightbox
      open={props.open}
      onClose={props.onClose}
      source={source}
      onKeyDown={drivePlaybackOnKeyDown}
      footer={<LargeVideoFooter {...props} onSkip={skip} />}
    >
      {props.isUnplayable ? (
        <UnplayableVideoTrouble source={source} onSearchOriginals={props.onSearchOriginals} />
      ) : (
        props.children
      )}
    </FileLightbox>
  );
}

/**
 * Below the video: the strip of the recording and the row of its controls. A video that cannot be played has neither;
 * the keys alone stay.
 */
function LargeVideoFooter(props: LargeVideoLightboxProps & { onSkip: (skipWay: SkipWay) => void }) {
  return props.isUnplayable ? (
    <div className={styles.keysOnly}>
      <LightboxKeyHints />
    </div>
  ) : (
    <div className={styles.largeVideoLightbox}>
      <SessionRecordingStrip {...props} />
      {/* plain: the row of the controls; what the room adds to it is a control of its own, not text */}
      <div className={styles.controls}>
        <PlaybackButton playback={props.playback} disabled={!props.canPlay} />
        <Button
          className={styles.control}
          disabled={!props.canPlay}
          aria-keyshortcuts="F8 F3"
          onClick={() => props.onSkip("back")}
        >
          <Trans comment="Button below a video shown large: moves the playback five seconds back">− 5 s</Trans>
          <Kbd>F8</Kbd>
        </Button>
        <Button
          className={styles.control}
          disabled={!props.canPlay}
          aria-keyshortcuts="F9 F5"
          onClick={() => props.onSkip("forward")}
        >
          <Trans comment="Button below a video shown large: moves the playback five seconds on">+ 5 s</Trans>
          <Kbd>F9</Kbd>
        </Button>
        {props.playbackRateControl}
        <PlaybackReadout
          source={props.source}
          playback={props.playback}
          recordingDurationMs={props.recordingDurationMs}
        />
        {/* plain: the end of the row; the room's choice of sound is a control of its own, not text */}
        <div className={styles.controlsEnd}>
          {props.audioSourceChoice}
          <LightboxKeyHints />
        </div>
      </div>
    </div>
  );
}

/** The strip of the recording with the envelope the audio analysis has measured for it, if it has. */
function SessionRecordingStrip(props: LargeVideoLightboxProps) {
  const { source, sessionView } = props;
  const platform = usePlatform();
  const envelopes = useQuery(getEnvelopesQuery(platform, sessionView.session.id, sessionView.analyzedCount ?? 0)).data;
  return (
    <RecordingStrip
      playback={props.playback}
      canSeek={props.canPlay}
      recordingDurationMs={props.recordingDurationMs}
      startPlainDateTimeMs={source.startPlainDateTimeMs}
      sourceKind={source.sourceKind}
      loudnessValues={envelopes?.[source.id]?.loudnessValues ?? null}
      transcriptLineAtMediaMsList={props.transcriptLineAtMediaMsList ?? NO_TRANSCRIPT_LINES}
    />
  );
}

/** “Abspielen”, the main button of the large video, “Anhalten” while it plays; it names F4 on itself; the space bar does the same. */
function PlaybackButton({ playback, disabled }: { playback: LargeVideoPlayback; disabled: boolean }) {
  const isPlaying = useIsLargeVideoPlaying(playback);
  return (
    <Button
      className={styles.control}
      variant="primary"
      icon={isPlaying ? "pause" : "play"}
      disabled={disabled}
      aria-keyshortcuts={`${PLAYBACK_KEY} Space`}
      onClick={playback.togglePlayback}
    >
      {isPlaying ? (
        <Trans comment="Main button below a video shown large while it plays: pauses it">Anhalten</Trans>
      ) : (
        <Trans comment="Main button below a video shown large: plays it">Abspielen</Trans>
      )}
      <Kbd className={styles.keyOnAccent}>{PLAYBACK_KEY}</Kbd>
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
  playback: LargeVideoPlayback;
  recordingDurationMs: number;
}) {
  const positionSeconds = useLargeVideoPositionSeconds(props.playback);
  const positionText = formatDuration(positionSeconds * SECOND_DURATION_MS);
  const durationText = formatDuration(props.recordingDurationMs);
  const { startPlainDateTimeMs } = props.source;
  const plainTimeString =
    startPlainDateTimeMs === null
      ? null
      : toPlainTimeString(startPlainDateTimeMs + positionSeconds * SECOND_DURATION_MS);
  return (
    <p className={styles.readout}>
      {plainTimeString !== null && (
        <strong className={styles.plainTime}>
          <Trans comment="Below a video shown large: the time of day at the point the playback stands at; {plainTimeString}: like 10:41:34">
            <time dateTime={plainTimeString}>{plainTimeString}</time> Uhr
          </Trans>
        </strong>
      )}
      <small className={styles.position}>
        <Trans comment="Below a video shown large, after the time of day: {positionText}: where the playback stands in the file, like 8:22; {durationText}: length of the recording, like 14:10">
          Stelle {positionText} von {durationText}
        </Trans>
      </small>
    </p>
  );
}

/**
 * On the stage in the place of a video that cannot be played: the sentence that names the recording, and for a file
 * whose original is not at its place the reason and “Originale suchen…”. Why a file that is there does not play (its
 * format) the app does not know, so it does not say.
 */
function UnplayableVideoTrouble(props: {
  source: Pick<SourceView, "label" | "file">;
  onSearchOriginals: (() => void) | undefined;
}) {
  const { label: recordingLabel, file: fileState } = props.source;
  const isOriginalMissing = fileState === "missing";
  return (
    <LightboxTrouble
      heading={
        <Trans comment="In the place of a video shown large that cannot be played; {recordingLabel}: short name of the recording, such as V-03">
          {recordingLabel} lässt sich nicht abspielen.
        </Trans>
      }
      actions={
        isOriginalMissing && props.onSearchOriginals ? (
          <Button onClick={props.onSearchOriginals}>
            <Trans comment="Button in the place of a video shown large whose original file is missing: leads to the page “Originaldateien”, where missing originals are looked for">
              Originale suchen…
            </Trans>
          </Button>
        ) : undefined
      }
    >
      {isOriginalMissing ? (
        <Trans comment="Below the sentence that a video shown large cannot be played, when its original file is not at its place">
          Feldspur findet das Original nicht. Im Projekt ist nichts verloren; oft ist nur die Festplatte nicht
          angeschlossen.
        </Trans>
      ) : undefined}
    </LightboxTrouble>
  );
}

/** Whether a key was pressed on an entry of an open menu or choice, which moves and chooses by keys itself. */
function isInOpenList(event: KeyboardEvent<HTMLDialogElement>): boolean {
  return (event.target as HTMLElement).closest(OPEN_LIST_ENTRY_SELECTOR) !== null;
}

/** Whether a key, as `KeyboardEvent.key` names it, skips. */
function isSkipKey(key: string): key is keyof typeof SKIP_KEYS {
  return Object.hasOwn(SKIP_KEYS, key);
}
