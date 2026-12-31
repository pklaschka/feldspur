import { useLingui } from "@lingui/react/macro";
import { useEffect, useId, useRef } from "react";
import type { SessionView } from "../../../shared/api.ts";
import { useErrorToast } from "../../errors/index.ts";
import { useCommand } from "../../commands/index.ts";
import { Button, Slider, Switch } from "../../ui/index.ts";
import type { AxisRange } from "../../session/index.ts";
import { TIMELINE_COMMANDS } from "./commands.ts";
import type { TimelineViewport } from "./axis/timelineViewport.ts";
import { Legend } from "./Legend.tsx";
import { PlaybackButton } from "./playback/PlaybackButton.tsx";
import { PlaybackTimeField } from "./playback/PlaybackTimeField.tsx";
import { useEpisodesSwitchMutation } from "./episodes/useEpisodesSwitchMutation.ts";
import styles from "./TimelineToolbar.module.css";
import { getInvokerProps } from "../../ui/index.ts";

/** Properties of `TimelineToolbar`. */
export interface TimelineToolbarProps {
  viewport: TimelineViewport;
  axisRange: AxisRange;
  /** The session on the axis: whether it forms episodes, and whose switch this is. */
  session: SessionView["session"];
}

/** The slider counts the zoom in this many steps from “everything fits” to closest. */
const ZOOM_STEPS = 100;
/** How far `+` and `−` move the slider, as a fraction of its length. */
const ZOOM_KEY_SLIDER_FRACTION = 0.1;

/**
 * The bar above the time axis: at its start “Abspielen”, the time under the playhead and the switch “Episoden
 * zeigen”, which turns the session's episodes on and off; at its end the legend (“Zeichenerklärung”) and the zoom.
 */
export function TimelineToolbar({ viewport, axisRange, session }: TimelineToolbarProps) {
  const { t } = useLingui();
  const showErrorToast = useErrorToast();
  const legendId = useId();
  const playbackButtonRef = useRef<HTMLButtonElement>(null);
  const episodesSwitchMutation = useEpisodesSwitchMutation(session.id);
  return (
    <div className={styles.timelineToolbar}>
      <PlaybackButton ref={playbackButtonRef} />
      <PlaybackTimeField axisRange={axisRange} onLeave={() => playbackButtonRef.current?.focus()} />
      <Switch
        checked={session.episodes}
        onChange={(hasEpisodes) =>
          episodesSwitchMutation.mutate(hasEpisodes, {
            onError: showErrorToast,
          })
        }
      >
        {t({
          comment:
            "Switch above the time axis: on, the session forms episodes (the stretches in which something was recorded) and shows them as a row above the tracks",
          message: "Episoden zeigen",
        })}
      </Switch>
      <div className={styles.view}>
        <Button
          className={styles.legendButton}
          variant="ghost"
          size="sm"
          icon="help"
          aria-haspopup="dialog"
          {...getInvokerProps(legendId, "toggle-popover")}
        >
          {t({
            comment: "Button above the time axis that opens the small sheet explaining the shapes on the axis",
            message: "Zeichenerklärung",
          })}
        </Button>
        <Legend id={legendId} />
        <ZoomSlider viewport={viewport} />
      </div>
    </div>
  );
}

/**
 * The zoom of the time axis as a slider, from “everything fits” to closest. The commands `zoomIn` and `zoomOut` (`+`,
 * `−`) move it by a tenth of its length.
 */
function ZoomSlider({ viewport }: { viewport: TimelineViewport }) {
  const { t } = useLingui();
  const zoomSlider = useRef<HTMLInputElement>(null);
  // The wheel changes the zoom many times per second: the slider is written to, not drawn anew.
  useEffect(() => {
    const writeZoomSliderValue = () => {
      if (!zoomSlider.current) return;
      zoomSlider.current.value = String(Math.round(viewport.getViewState().sliderFraction * ZOOM_STEPS));
    };
    writeZoomSliderValue();
    return viewport.subscribe(writeZoomSliderValue);
  }, [viewport]);
  const zoomBy = (sliderFractionChange: number) =>
    viewport.zoomToSliderFraction(
      Math.min(Math.max(viewport.getViewState().sliderFraction + sliderFractionChange, 0), 1),
    );
  useCommand(TIMELINE_COMMANDS.zoomIn, () => zoomBy(ZOOM_KEY_SLIDER_FRACTION));
  useCommand(TIMELINE_COMMANDS.zoomOut, () => zoomBy(-ZOOM_KEY_SLIDER_FRACTION));
  return (
    <Slider
      icon="zoom"
      label={t({
        comment: "Name of the slider above the time axis that sets how closely one looks at it",
        message: "Zeitachse vergrößern",
      })}
      min={0}
      max={ZOOM_STEPS}
      step={1}
      ref={zoomSlider}
      onChange={(sliderValue) => viewport.zoomToSliderFraction(sliderValue / ZOOM_STEPS)}
    />
  );
}
