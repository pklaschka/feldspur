/**
 * Checkbox and radio buttons: choices that apply together with the form around them (where a change applies at once,
 * use `Switch`). Native controls, drawn in `ui.css`; the label stands behind the control and is part of the target.
 */
import { useId, type ReactNode } from "react";
import { cx } from "./cx.ts";

/** Properties of `Checkbox`. */
export interface CheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  /**
   * Always on and not to be changed, such as the session transcript in the output: shown with a lock instead of a
   * tick, so “fixed” does not look like “chosen but greyed out”.
   */
  locked?: boolean;
  className?: string;
  /** The label. */
  children: ReactNode;
}

/** A checkbox with its label. */
export function Checkbox(props: CheckboxProps) {
  return (
    <label className={cx("inline-flex min-h-6 items-center gap-2", props.disabled && "text-muted", props.className)}>
      <input
        type="checkbox"
        className="ui-checkbox"
        data-locked={props.locked ? "" : undefined}
        checked={props.locked ? true : props.checked}
        disabled={props.disabled || props.locked}
        onChange={(event) => props.onChange(event.target.checked)}
      />
      <span>{props.children}</span>
    </label>
  );
}

/** One choice of a `RadioGroup`. */
interface RadioOption<T extends string> {
  value: T;
  label: ReactNode;
  /** A sentence below the label on what the choice means. */
  description?: ReactNode;
  disabled?: boolean;
}

/** Properties of `RadioGroup`. */
export interface RadioGroupProps<T extends string> {
  /** What is being chosen; shown above the choices. */
  legend: ReactNode;
  value: T | null;
  onChange: (value: T) => void;
  options: readonly RadioOption<T>[];
  className?: string;
}

/**
 * A choice of exactly one from a few, each with room for a sentence of explanation. For short labels in a row see
 * `Segmented`.
 */
export function RadioGroup<T extends string>(props: RadioGroupProps<T>) {
  const name = useId();
  return (
    <fieldset className={cx("flex min-w-0 flex-col gap-1.5", props.className)}>
      <legend className="mb-1.5 text-ink-2">{props.legend}</legend>
      {props.options.map((option) => (
        <label key={option.value} className={cx("flex min-h-6 items-start gap-2", option.disabled && "text-muted")}>
          <input
            type="radio"
            className="ui-radio mt-[3px]"
            name={name}
            checked={option.value === props.value}
            disabled={option.disabled}
            onChange={() => props.onChange(option.value)}
          />
          <span className="min-w-0">
            {option.label}
            {option.description && <span className="block text-[0.86rem] text-muted">{option.description}</span>}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
