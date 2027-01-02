import { Icon, type IconName } from "../../ui/index.ts";
import styles from "./PlaybackActionSign.module.css";

/** The sign a video shows at the moment. */
export interface ShownPlaybackActionSign {
  playbackAction: PlaybackAction;
  /** Counts the signs, so that the next click starts a new one although the last one has not faded yet. */
  signNumber: number;
}

/** What a click on a video can do to its playback, each with its icon. */
const PLAYBACK_ACTION_ICONS = {
  play: "play",
  pause: "pause",
} as const satisfies Record<string, IconName>;

/** What a click on a video does to its playback. */
export type PlaybackAction = keyof typeof PLAYBACK_ACTION_ICONS;

/**
 * The brief sign in the middle of a video that says whether the click on it plays or pauses. It fades by itself. Render
 * it beside the `<video>`, in a positioned element that has the video in its middle; `usePlaybackActionSign` holds what
 * it shows. It is for the eye only and lets clicks through to the video: screen readers learn the state from the button
 * “Abspielen” or “Anhalten”.
 */
export function PlaybackActionSign(props: {
  /** `null`: no sign. */
  shownSign: ShownPlaybackActionSign | null;
  /** Called once the sign has faded, to remove it. */
  onFaded: () => void;
}) {
  if (props.shownSign === null) return null;
  const { playbackAction, signNumber } = props.shownSign;
  return (
    <span
      key={signNumber}
      className={styles.playbackActionSign}
      aria-hidden="true"
      data-playback-action={playbackAction}
      onAnimationEnd={props.onFaded}
    >
      <Icon name={PLAYBACK_ACTION_ICONS[playbackAction]} />
    </span>
  );
}
