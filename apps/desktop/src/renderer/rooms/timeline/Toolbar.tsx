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
  const zoom = useRef<HTMLInputElement>(null);
  // The wheel changes the zoom many times per second: the slider is written to, not drawn anew.
  useEffect(() => {
    const write = () => {
      if (zoom.current) zoom.current.value = String(Math.round(axisView.getSnapshot().sliderShare * ZOOM_STEPS));
    };
    write();
    return axisView.subscribe(write);
  }, [axisView]);
  return (
    <div className={styles.toolbar}>
      <Slider
        className={styles.zoom}
        icon="zoom"
        label={t({
          comment: "Name of the slider above the time axis that sets how closely one looks at it",
          message: "Zeitachse vergrößern",
        })}
        min={0}
        max={ZOOM_STEPS}
        step={1}
        ref={zoom}
        onChange={(value) => axisView.zoomToSliderShare(value / ZOOM_STEPS)}
      />
    </div>
  );
}
