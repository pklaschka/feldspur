/**
 * Slider (= „Regler“): one value on a stretch, set by dragging or with the arrow keys, such as the zoom of the time
 * axis or a point in a recording. A native `<input type="range">` in the look of the app; keyboard and screen reader
 * support stay with the browser.
 */
import type { Ref } from "react";
import { cx } from "./cx.ts";
import { Icon, type IconName } from "./Icon.tsx";
import styles from "./Slider.module.css";

/** Properties of `Slider`. */
export interface SliderProps {
  /** Name of the slider for screen readers: what is being set. */
  label: string;
  min: number;
  max: number;
  /** Smallest change; the arrow keys move by it. */
  // generic: like `min` and `max` the attribute of `<input type="range">` it is handed to.
  step: number;
  /**
   * The value. Leave it out for a slider whose value changes many times per second from outside React (the zoom while
   * the wheel turns): such a slider is written to through `ref`.
   */
  value?: number;
  onChange: (value: number) => void;
  /** The value in words for screen readers, where the number alone says little (“1:12 von 4:10”). */
  valueText?: string;
  /** Icon in front of the track that says what the slider sets. */
  icon?: IconName;
  /** The `<input>` itself, for writing its value without drawing anew. */
  ref?: Ref<HTMLInputElement>;
  className?: string;
}

/** A slider: a track with a thumb that sets one value between `min` and `max`. */
export function Slider({ ref, ...props }: SliderProps) {
  return (
    <label className={cx(styles.slider, props.className)}>
      {props.icon && <Icon iconName={props.icon} />}
      <input
        type="range"
        ref={ref}
        aria-label={props.label}
        className={styles.track}
        min={props.min}
        max={props.max}
        step={props.step}
        value={props.value}
        aria-valuetext={props.valueText}
        onChange={(event) => props.onChange(event.target.valueAsNumber)}
      />
    </label>
  );
}
