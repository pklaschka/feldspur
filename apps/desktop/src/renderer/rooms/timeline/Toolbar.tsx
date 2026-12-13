import { useLingui } from "@lingui/react/macro";
import { useEffect, useRef } from "react";
import { Slider } from "../../ui/index.ts";
import type { AxisView } from "./axisView.ts";
import styles from "./Toolbar.module.css";

/** The slider counts the zoom in this many steps from “everything fits” to closest. */
const ZOOM_STEPS = 100;

/**
 * The bar above the time axis. For now it holds the zoom at its right end; playing, the time under the playhead, the
 * switch for the episodes and the legend take their places to the left of it with the next steps of stage 4.
 */
export function Toolbar({ axisView }: { axisView: AxisView }) {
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
