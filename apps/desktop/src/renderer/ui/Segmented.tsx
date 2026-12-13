/**
 * Segmented choice (DESIGN.md, “Auswahl”): a connected row of buttons, of which one is chosen, such as the
 * resolution of the montage video or the tasks of the timeline. For screen readers and the keyboard it is a group of
 * radio buttons: one tab stop, arrow keys change the choice. While something else stands in the place of all choices
 * (`value` `null`), none is chosen; Tab then reaches the first choice that can be chosen, and Space chooses it.
 */
import { useId } from "react";
import { cx } from "./cx.ts";
import styles from "./Segmented.module.css";

/** The heights of a segmented row, each with its class in `Segmented.module.css`; the usual one needs none. */
const SIZES = {
  /** As tall as a button: the height of `.segmented` itself. */
  md: undefined,
  /** As tall as a small button, inside rows and bars. */
  sm: styles.small,
} as const satisfies Record<string, string | undefined>;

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
  /** The chosen option; `null` while none is chosen (something else takes the place of all of them). */
  value: T | null;
  onChange: (value: T) => void;
  options: readonly SegmentedOption<T>[];
  size?: keyof typeof SIZES;
  /** Stretches the row to the full width, all choices equally wide. */
  fill?: boolean;
  className?: string;
}

/** A connected row of choices of which one is chosen, or none while something else stands in their place. */
export function Segmented<T extends string>(props: SegmentedProps<T>) {
  const name = useId();
  return (
    <div
      role="radiogroup"
      aria-label={props.label}
      data-fill={props.fill || undefined}
      className={cx(styles.segmented, SIZES[props.size ?? "md"], props.className)}
    >
      {props.options.map((option) => (
        <label key={option.value} className={styles.segment}>
          <input
            type="radio"
            data-visually-hidden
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
