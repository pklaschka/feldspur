/**
 * Checkbox and radio buttons: choices that apply together with the form around them (where a change applies at once,
 * use `Switch`). Native controls, drawn in `Checkbox.module.css`; the label comes after the control and is part of the
 * target.
 */
import { useEffect, useId, useRef, type ReactNode } from "react";
import styles from "./Checkbox.module.css";
import { cx } from "../cx.ts";

/** Properties of `Checkbox`. */
export interface CheckboxProps {
  checked: boolean;
  /** `shiftKey` says that Shift was held: in a list, the caller may then choose everything up to this box. */
  onChange: (checked: boolean, shiftKey: boolean) => void;
  /** Some of what the box stands for is chosen, not all: drawn with a dash. Only for a box above a list. */
  indeterminate?: boolean;
  /** The label is only read out, for a box in a table cell whose row says what it is. */
  labelHidden?: boolean;
  disabled?: boolean;
  /**
   * Stays as `checked` says and is not to be changed: on, such as the session transcript in the export, or off, such as
   * a session without anything to export. Shown with a lock, so “fixed” does not look like “chosen but greyed out”.
   */
  locked?: boolean;
  className?: string;
  /** The label. */
  children: ReactNode;
}

/** Properties of `RadioGroup`. */
export interface RadioGroupProps<T extends string> {
  /** What is being chosen; shown above the choices. */
  legend: ReactNode;
  value: T | null;
  onChange: (value: T) => void;
  choices: readonly RadioOption<T>[];
  /** How the choices look (`RADIO_GROUP_APPEARANCES`); `"plain"` lines by default. */
  appearance?: RadioGroupAppearance;
  className?: string;
}

/** One choice of a `RadioGroup`. */
interface RadioOption<T extends string> {
  value: T;
  label: ReactNode;
  /** A sentence below the label on what the choice means. */
  description?: ReactNode;
  disabled?: boolean;
}

/** The looks of the choices of a `RadioGroup`, each with the class of one choice in `Checkbox.module.css`. */
const RADIO_GROUP_APPEARANCES = {
  /** Plain lines, the dot before the label. */
  plain: styles.option,
  /**
   * Each choice a framed card, the chosen one tinted: for a weighty choice whose options each carry a sentence on what
   * follows (“Welche Uhrzeit gilt?”).
   */
  cards: styles.card,
} as const satisfies Record<string, string>;

/** How the choices of a `RadioGroup` look: `plain` lines, or `cards` for a weighty choice. */
type RadioGroupAppearance = keyof typeof RADIO_GROUP_APPEARANCES;

/** A checkbox with its label. */
export function Checkbox(props: CheckboxProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  // “Some, not all” exists only as a property of the element, not as an attribute.
  useEffect(() => {
    if (inputRef.current) inputRef.current.indeterminate = Boolean(props.indeterminate);
  }, [props.indeterminate]);
  return (
    <label className={cx(styles.checkbox, props.className)}>
      <input
        ref={inputRef}
        type="checkbox"
        className={styles.box}
        data-locked={props.locked || undefined}
        checked={props.checked}
        disabled={props.disabled || props.locked}
        onChange={(event) => props.onChange(event.target.checked, (event.nativeEvent as MouseEvent).shiftKey === true)}
      />
      <span data-visually-hidden={props.labelHidden || undefined}>{props.children}</span>
    </label>
  );
}

/**
 * A choice of exactly one from a few, each with room for a sentence of explanation. For short labels in a row see
 * `Segmented`.
 */
export function RadioGroup<T extends string>(props: RadioGroupProps<T>) {
  const name = useId();
  return (
    <fieldset className={cx(styles.radioGroup, props.className)}>
      <legend>{props.legend}</legend>
      {props.choices.map((option) => (
        <label key={option.value} className={RADIO_GROUP_APPEARANCES[props.appearance ?? "plain"]}>
          <input
            type="radio"
            className={styles.dot}
            name={name}
            checked={option.value === props.value}
            disabled={option.disabled}
            onChange={() => props.onChange(option.value)}
          />
          <span className={styles.text}>
            {option.label}
            {option.description && <small className={styles.description}>{option.description}</small>}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
