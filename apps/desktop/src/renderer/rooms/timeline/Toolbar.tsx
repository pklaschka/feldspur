import { useLingui } from "@lingui/react/macro";
import { useEffect, useRef } from "react";
import { Slider } from "../../ui/index.ts";
import type { AxisRange } from "./axis.ts";
import type { AxisView } from "./axisView.ts";
import { PlaybackButton } from "./PlaybackButton.tsx";
import { PlaybackTimeField } from "./PlaybackTimeField.tsx";
import styles from "./Toolbar.module.css";

/** The slider counts the zoom in this many steps from “everything fits” to closest. */
const ZOOM_STEPS = 100;

/**
 * The bar above the time axis: at its start “Abspielen” and the time under the playhead, at its end the zoom. The
 * switch for the episodes and the legend take their places between them with the next steps of stage 4.
 */
export function Toolbar({ axisView, range }: { axisView: AxisView; range: AxisRange }) {
  const { t } = useLingui();
  const zoomSlider = useRef<HTMLInputElement>(null);
  // The wheel changes the zoom many times per second: the slider is written to, not drawn anew.
  useEffect(() => {
    const writeZoomSliderValue = () => {
      if (!zoomSlider.current) return;
      zoomSlider.current.value = String(Math.round(axisView.getSnapshot().sliderFraction * ZOOM_STEPS));
    };
    writeZoomSliderValue();
    return axisView.subscribe(writeZoomSliderValue);
  }, [axisView]);
  return (
    <div className={styles.toolbar}>
      <PlaybackButton />
      <PlaybackTimeField range={range} />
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
        onChange={(sliderValue) => axisView.zoomToSliderFraction(sliderValue / ZOOM_STEPS)}
      />
    </div>
  );
}
