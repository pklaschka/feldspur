import { useLingui } from "@lingui/react/macro";
import { useEffect, useRef } from "react";
import { Slider } from "../../ui/index.ts";
import type { AxisRange } from "./axis.ts";
import type { TimelineViewport } from "./timelineViewport.ts";
import { PlaybackButton } from "./PlaybackButton.tsx";
import { PlaybackTimeField } from "./PlaybackTimeField.tsx";
import styles from "./TimelineToolbar.module.css";

/** The slider counts the zoom in this many steps from “everything fits” to closest. */
const ZOOM_STEPS = 100;

/**
 * The bar above the time axis: at its start “Abspielen” and the time under the playhead, at its end the zoom. The
 * switch for the episodes and the legend take their places between them with the next steps of stage 4.
 */
export function TimelineToolbar({ viewport, axisRange }: { viewport: TimelineViewport; axisRange: AxisRange }) {
  const { t } = useLingui();
  const zoomSlider = useRef<HTMLInputElement>(null);
  // The wheel changes the zoom many times per second: the slider is written to, not drawn anew.
  useEffect(() => {
    const writeZoomSliderValue = () => {
      if (!zoomSlider.current) return;
      zoomSlider.current.value = String(Math.round(viewport.getSnapshot().sliderFraction * ZOOM_STEPS));
    };
    writeZoomSliderValue();
    return viewport.subscribe(writeZoomSliderValue);
  }, [viewport]);
  return (
    <div className={styles.timelineToolbar}>
      <PlaybackButton />
      <PlaybackTimeField axisRange={axisRange} />
      <Slider
        className={styles.zoomSlider}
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
    </div>
  );
}
