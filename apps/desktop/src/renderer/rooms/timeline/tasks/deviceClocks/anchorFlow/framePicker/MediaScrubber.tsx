import { useLingui } from "@lingui/react/macro";
import { toMilliseconds } from "@feldspur/core/time";
import { formatDurationDigits } from "../../../../../../i18n/index.ts";
import { Button, IconButton, Slider } from "../../../../../../ui/index.ts";
import styles from "./MediaScrubber.module.css";

/** Properties of `MediaScrubber`. */
export interface MediaScrubberProps {
  /** Short name of the recording, such as “V-01”, for the names of the controls. */
  recordingLabel: string;
  /** Whether the recording has a picture; the step buttons then speak of pictures. */
  isVideo: boolean;
  durationMs: number;
  /** The current position in the recording, from its start. */
  atMediaMs: number;
  isPlaying: boolean;
  /** Moves the recording to a point. */
  onSeek: (atMediaMs: number) => void;
  /** Lets the recording play, or stops it. */
  onTogglePlayback: () => void;
}

/** One step of the two buttons beside the slider: a picture of a video at 25 pictures per second. */
const STEP_DURATION_MS = toMilliseconds({ milliseconds: 40 });

/** The slider moves in steps this long; finer goes with the step buttons. */
const SLIDER_STEP_DURATION_MS = toMilliseconds({ milliseconds: 100 });

/**
 * The line of controls below a recording in which a point is searched: play or stop, a slider over the whole
 * recording, and one small step back and forth. Arrow keys on the slider move it as well.
 */
export function MediaScrubber(props: MediaScrubberProps) {
  const { t } = useLingui();
  const { recordingLabel, isVideo, durationMs, atMediaMs, isPlaying } = props;
  const seekBy = (stepDurationMs: number) =>
    props.onSeek(Math.min(durationMs, Math.max(0, atMediaMs + stepDurationMs)));
  const atMediaDigits = formatDurationDigits(atMediaMs);
  const durationDigits = formatDurationDigits(durationMs);
  return (
    <div className={styles.mediaScrubber}>
      <IconButton
        size="sm"
        icon={isPlaying ? "pause" : "play"}
        label={
          isPlaying
            ? t({
                comment: "Name of the button that stops a recording in which a point is searched",
                message: "Anhalten",
              })
            : t({
                comment: "Name of the button that plays a recording in which a point is searched",
                message: "Abspielen",
              })
        }
        onClick={props.onTogglePlayback}
      />
      <Slider
        className={styles.slider}
        label={t({
          comment:
            "Name of the slider over a recording in which a point is searched; {recordingLabel}: short name like V-01",
          message: `Stelle in ${recordingLabel}`,
        })}
        min={0}
        max={durationMs}
        step={SLIDER_STEP_DURATION_MS}
        value={atMediaMs}
        valueText={t({
          comment:
            "Read out for the slider over a recording; {atMediaDigits}: the point in it, {durationDigits}: its length, both m:ss",
          message: `${atMediaDigits} von ${durationDigits}`,
        })}
        onChange={props.onSeek}
      />
      <StepButton isVideo={isVideo} isBackward onClick={() => seekBy(-STEP_DURATION_MS)} />
      <StepButton isVideo={isVideo} onClick={() => seekBy(STEP_DURATION_MS)} />
    </div>
  );
}

/** One small step back or on: a picture of a video, a short stretch of a sound recording. */
function StepButton({ isVideo, isBackward, onClick }: { isVideo: boolean; isBackward?: boolean; onClick: () => void }) {
  const { t } = useLingui();
  /* lingui-set comment="Name of a button below a recording that moves it one small step" */
  const pictureLabel = isBackward ? t`Ein Bild zurück` : t`Ein Bild vor`;
  const stretchLabel = isBackward ? t`Ein Stück zurück` : t`Ein Stück vor`;
  /* lingui-reset */
  return (
    <Button size="sm" aria-label={isVideo ? pictureLabel : stretchLabel} onClick={onClick}>
      {isBackward ? "‹" : "›"}
    </Button>
  );
}
