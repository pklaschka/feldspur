/**
 * Filter chips (design: the chips above the change log, “Alle Einsätze”, “14.09. Wochenmarkt”, …): a row of round
 * choices that narrows a list, of which one is chosen. For screen readers and the keyboard they are native radio
 * buttons in a `<fieldset>` (Modern Web Guidance, “forms”): one tab stop, arrow keys change the choice. Unlike
 * `Segmented`, the chips stand apart and wrap onto further lines, so the row may hold as many choices as the list has
 * kinds (one per session).
 */
import { useId } from "react";
import { cx } from "./cx.ts";
import styles from "./FilterChips.module.css";

/** One choice of a `FilterChips` row. */
interface FilterChip<T extends string> {
  value: T;
  label: string;
}

/** Properties of `FilterChips`. */
export interface FilterChipsProps<T extends string> {
  /** Name of the group for screen readers: what the list is narrowed by (“Einsatz”). */
  label: string;
  /** The chosen chip. */
  value: T;
  onChange: (value: T) => void;
  chips: readonly FilterChip<T>[];
  className?: string;
}

/** A row of chips that narrows a list, one of them chosen; the row wraps when the chips do not fit. */
export function FilterChips<T extends string>(props: FilterChipsProps<T>) {
  const name = useId();
  return (
    <fieldset className={cx(styles.filterChips, props.className)}>
      <legend data-visually-hidden>{props.label}</legend>
      {props.chips.map((chip) => (
        <label key={chip.value} className={styles.chip}>
          <input
            type="radio"
            data-visually-hidden
            name={name}
            checked={chip.value === props.value}
            onChange={() => props.onChange(chip.value)}
          />
          <span className={styles.label} data-text={chip.label}>
            {chip.label}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
