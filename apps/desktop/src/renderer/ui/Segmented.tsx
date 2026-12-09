/**
 * Segmented choice (DESIGN.md, “Auswahl”): a connected row of buttons, of which exactly one is chosen, such as the
 * resolution of the montage video or the tasks of the timeline. For screen readers and the keyboard it is a group of
 * radio buttons: one tab stop, arrow keys change the choice.
 */
import { useId } from "react";
import { cx } from "./cx.ts";
import styles from "./Segmented.module.css";

/** One choice of a `Segmented` row. */
interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  /** Small count behind the label: how much waits there (“Tagebuch 3”). */
  count?: number;
  disabled?: boolean;
}

/** Properties of `Segmented`. */
export interface SegmentedProps<T extends string> {
  /** Name of the group for screen readers: what is being chosen. */
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: readonly SegmentedOption<T>[];
  size?: "md" | "sm";
  /** Stretches the row to the full width, all choices equally wide. */
  fill?: boolean;
  className?: string;
}

/** A connected row of choices of which exactly one is chosen. */
export function Segmented<T extends string>(props: SegmentedProps<T>) {
  const name = useId();
  return (
    <div
      role="radiogroup"
      aria-label={props.label}
      data-size={props.size ?? "md"}
      data-fill={props.fill ? "" : undefined}
      className={cx(styles.segmented, props.className)}
    >
      {props.options.map((option) => (
        <label key={option.value} className={styles.segment}>
          <input
            type="radio"
            data-visually-hidden=""
            name={name}
            checked={option.value === props.value}
            disabled={option.disabled}
            onChange={() => props.onChange(option.value)}
          />
          <span className={styles.label} data-text={option.label}>
            {option.label}
          </span>
          {option.count !== undefined && <span className={styles.count}>{option.count}</span>}
        </label>
      ))}
    </div>
  );
}
