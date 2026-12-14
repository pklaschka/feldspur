import { useLingui } from "@lingui/react/macro";
import { useEffect, useRef } from "react";
import { Slider } from "../../ui/index.ts";
import type { TimelineViewport } from "./timelineViewport.ts";
import styles from "./TimelineToolbar.module.css";

/** The slider counts the zoom in this many steps from “everything fits” to closest. */
const ZOOM_STEPS = 100;

/**
 * The bar above the time axis. For now it holds the zoom at its right end; playing, the time under the playhead, the
 * switch for the episodes and the legend take their places to the left of it with the next steps of stage 4.
 */
export function TimelineToolbar({ viewport }: { viewport: TimelineViewport }) {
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
