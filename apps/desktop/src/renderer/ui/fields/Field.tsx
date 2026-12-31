/**
 * Field (= „Feld“): a label, the control and what belongs to it (a hint, an error). `Field` connects them, so a
 * screen reader reads label, hint and error with the control; the control inside (`TextInput`, `TextArea`, `Select`,
 * `PlainTimeInput`, `TagInput`) picks the connection up by itself.
 *
 * Errors are shown when the caller passes one, which is after leaving the field or on saving, not on every keystroke
 * (Modern Web Guidance, “forms”). An error is said in words and carries an icon, never only a red border. An error
 * that appears is also announced: by then focus is usually in the next field, and nothing else would read it
 * (“accessible-error-announcement”).
 */
import { toMilliseconds } from "@feldspur/core/time";
import { createContext, use, useEffect, useId, useRef, type ReactNode } from "react";
import { announce } from "../messages/announce.ts";
import { cx } from "../cx.ts";
import styles from "./Field.module.css";
import { Icon } from "../Icon.tsx";

/** Properties of `Field`. */
export interface FieldProps {
  label: ReactNode;
  /** Lasting help below the control: format, consequence, where the value shows up. */
  hint?: ReactNode;
  /** What is wrong and how to fix it. Present means: the control is marked invalid. */
  error?: ReactNode;
  /** `row` puts the label to the left in a fixed column, as in the forms of “Projekt und Datensatz”. */
  layout?: keyof typeof LAYOUTS;
  className?: string;
  /** The control. */
  children: ReactNode;
}

interface FieldConnection {
  id: string;
  describedBy: string | undefined;
  invalid: boolean;
}

/** Properties a control may be given directly and that `Field` otherwise supplies. */
interface ControlAttributes {
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean | "true" | "false";
}

const FieldContext = createContext<FieldConnection | null>(null);

/** How label and control stand to each other, each with its class in `Field.module.css`; the usual one needs none. */
const LAYOUTS = {
  /** The label above its control: the layout of `.field` itself. */
  stack: undefined,
  /** The label to the left in a fixed column; above the control on a page too narrow for both (`WithAside`). */
  row: styles.row,
} as const satisfies Record<string, string | undefined>;

/** A moment, so the announcement does not talk over the name of the field focus just moved to. */
const ANNOUNCE_DELAY_DURATION_MS = toMilliseconds({ milliseconds: 400 });

/** A label with its control, hint and error. */
export function Field(props: FieldProps) {
  const id = useId();
  const errorElement = useAnnouncedError(Boolean(props.error));
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describingIds = [props.error && errorId, props.hint && hintId].filter(Boolean).join(" ");
  const describedBy = describingIds || undefined;
  return (
    <div className={cx(styles.field, LAYOUTS[props.layout ?? "stack"], props.className)}>
      <label htmlFor={id} className={styles.label}>
        {props.label}
      </label>
      <div className={styles.control}>
        <FieldContext value={{ id, describedBy, invalid: Boolean(props.error) }}>{props.children}</FieldContext>
        {props.error && (
          <div id={errorId} ref={errorElement} className={styles.error}>
            <Icon name="warning" />
            <p>{props.error}</p>
          </div>
        )}
        {props.hint && (
          <p id={hintId} className={styles.hint}>
            {props.hint}
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * Several controls under one label, where `Field` holds exactly one: the people of a dataset, a list of free fields.
 * Laid out like a `Field`, so both stand in the same columns of a form. It is a `<fieldset>` named by its `<legend>`,
 * the elements HTML has for exactly this; every control inside needs a name of its own (`aria-label`).
 *
 * @param props.hint Lasting help below the controls; read out as the description of the group.
 * @param props.layout As for `Field`: `row` puts the label to the left in a fixed column.
 */
export function FieldGroup(props: {
  label: ReactNode;
  hint?: ReactNode;
  layout?: FieldProps["layout"];
  className?: string;
  children: ReactNode;
}) {
  const hintId = `${useId()}-hint`;
  return (
    <fieldset
      aria-describedby={props.hint ? hintId : undefined}
      className={cx(styles.field, LAYOUTS[props.layout ?? "stack"], props.className)}
    >
      <legend className={styles.label}>{props.label}</legend>
      <div className={styles.control}>
        {props.children}
        {props.hint && (
          <p id={hintId} className={styles.hint}>
            {props.hint}
          </p>
        )}
      </div>
    </fieldset>
  );
}

/**
 * What a control inside a `Field` needs to be connected to label, hint and error. Outside a `Field` it returns what was
 * passed in; the control then needs an `aria-label`.
 */
export function useFieldAttributes(own: ControlAttributes = {}): ControlAttributes {
  const field = use(FieldContext);
  if (!field) return own;
  return {
    id: own.id ?? field.id,
    "aria-describedby": [own["aria-describedby"], field.describedBy].filter(Boolean).join(" ") || undefined,
    "aria-invalid": own["aria-invalid"] ?? field.invalid,
  };
}

/** Announces the text of an error when it appears or changes, but not one that was there from the start. */
function useAnnouncedError(present: boolean) {
  const element = useRef<HTMLParagraphElement>(null);
  const last = useRef<string | null>(null);
  // Syncs the live region with the error text as it stands in the page after each drawing.
  useEffect(() => {
    const text = present ? (element.current?.textContent ?? "") : "";
    // First run: remember what is there without reading it out.
    const first = last.current === null;
    const changed = text !== last.current;
    last.current = text;
    if (first || !changed || !text) return;
    const timer = setTimeout(() => announce(text), ANNOUNCE_DELAY_DURATION_MS);
    return () => clearTimeout(timer);
  });
  return element;
}
