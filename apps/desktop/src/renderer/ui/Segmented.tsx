/**
 * Segmented choice (DESIGN.md, “Auswahl”): a connected row of buttons, of which exactly one is chosen, such as the
 * resolution of the montage video or the tasks of the timeline. For screen readers and the keyboard it is a group of
 * radio buttons: one tab stop, arrow keys change the choice.
 */
import { useId } from "react";
import { cx } from "./cx.ts";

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
      className={cx(
        "overflow-hidden rounded-lg border border-line-2 bg-panel dark:border-ctl",
        props.fill ? "flex w-full" : "inline-flex flex-none",
        props.size === "sm" ? "h-7 text-[13px]" : "h-8 text-[13.5px]",
        props.className,
      )}
    >
      {props.options.map((option) => (
        <label key={option.value} className={cx("ui-segment", props.fill && "flex-1")}>
          <input
            type="radio"
            className="sr-only"
            name={name}
            checked={option.value === props.value}
            disabled={option.disabled}
            onChange={() => props.onChange(option.value)}
          />
          <span className="ui-segment-label" data-text={option.label}>
            {option.label}
          </span>
          {option.count !== undefined && <span className="ui-segment-count">{option.count}</span>}
        </label>
      ))}
    </div>
  );
}
