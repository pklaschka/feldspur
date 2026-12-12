/**
 * The plain controls of a form: one line of text, several lines, a choice from a list. Native elements with the look of
 * the design (DESIGN.md, “Inputs / Fields”; `Input.module.css`). Inside a `Field` they are connected to its label;
 * on their own they need an `aria-label`.
 */
import type { ComponentProps } from "react";
import { joinClassNames } from "./cx.ts";
import { useFieldAttributes } from "./Field.tsx";
import styles from "./Input.module.css";

/**
 * Class of the frame every field shares (border, ground, rounding, the red border of an invalid entry). For the
 * building blocks in `ui` that are a field but not one of the elements here: `TimeOfDayInput`, `TagInput`.
 */
export const FIELD_FRAME = styles.input;

/** One line of text. */
export function TextInput(props: ComponentProps<"input">) {
  const { className, id, "aria-describedby": describedBy, "aria-invalid": invalid, ...rest } = props;
  const field = useFieldAttributes({ id, "aria-describedby": describedBy, "aria-invalid": invalid as boolean });
  return <input type="text" {...rest} {...field} className={joinClassNames(styles.input, className)} />;
}

/** Several lines of text. Grows with what is typed, from two lines up to a third of the window. */
export function TextArea(props: ComponentProps<"textarea">) {
  const { className, id, "aria-describedby": describedBy, "aria-invalid": invalid, ...rest } = props;
  const field = useFieldAttributes({ id, "aria-describedby": describedBy, "aria-invalid": invalid as boolean });
  return <textarea rows={2} {...rest} {...field} className={joinClassNames(styles.input, className)} />;
}

/**
 * A choice from a list that is too long for a segmented row. A native `<select>` whose list is drawn in the look of the
 * app (`appearance: base-select`, Modern Web Guidance “branded-select-styling”); keyboard, type-ahead and screen reader
 * support stay with the browser. The choices are `<option>` elements.
 */
export function Select(props: ComponentProps<"select">) {
  const { className, id, "aria-describedby": describedBy, "aria-invalid": invalid, ...rest } = props;
  const field = useFieldAttributes({ id, "aria-describedby": describedBy, "aria-invalid": invalid as boolean });
  return <select {...rest} {...field} className={joinClassNames(styles.input, className)} />;
}
