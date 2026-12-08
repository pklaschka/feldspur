/**
 * Field (= „Feld“): a label, the control and what belongs to it (a hint, an error). `Field` connects them, so a
 * screen reader reads label, hint and error with the control; the control inside (`TextInput`, `TextArea`, `Select`,
 * `ClockInput`, `TagInput`) picks the connection up by itself.
 *
 * Errors are shown when the caller passes one, which is after leaving the field or on saving, not on every keystroke
 * (Modern Web Guidance, “forms”). An error is said in words and carries an icon, never only a red border. An error
 * that appears is also announced: by then focus is usually in the next field, and nothing else would read it
 * (“accessible-error-announcement”).
 */
import { createContext, use, useEffect, useId, useRef, type ReactNode } from "react";
import { announce } from "./announce.ts";
import { cx } from "./cx.ts";
import { Icon } from "./Icon.tsx";

interface FieldConnection {
  id: string;
  describedBy: string | undefined;
  invalid: boolean;
}

const FieldContext = createContext<FieldConnection | null>(null);

/** Properties a control may be given directly and that `Field` otherwise supplies. */
interface ControlAttributes {
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean | "true" | "false";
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

/** Properties of `Field`. */
export interface FieldProps {
  label: ReactNode;
  /** Lasting help below the control: format, consequence, where the value shows up. */
  hint?: ReactNode;
  /** What is wrong and how to fix it. Present means: the control is marked invalid. */
  error?: ReactNode;
  /** `row` puts the label to the left in a fixed column, as in the forms of “Projekt und Datensatz”. */
  layout?: "stack" | "row";
  className?: string;
  /** The control. */
  children: ReactNode;
}

/** A moment, so the announcement does not talk over the name of the field focus just moved to. */
const ANNOUNCE_AFTER_MS = 400;

/** Announces the text of an error when it appears or changes, but not one that was there from the start. */
function useAnnouncedError(present: boolean) {
  const element = useRef<HTMLParagraphElement>(null);
  const last = useRef<string | null>(null);
  useEffect(() => {
    const text = present ? (element.current?.textContent ?? "") : "";
    // First run: remember what is there without reading it out.
    const first = last.current === null;
    const changed = text !== last.current;
    last.current = text;
    if (first || !changed || !text) return;
    const timer = setTimeout(() => announce(text), ANNOUNCE_AFTER_MS);
    return () => clearTimeout(timer);
  });
  return element;
}

/** A label with its control, hint and error. */
export function Field(props: FieldProps) {
  const id = useId();
  const errorElement = useAnnouncedError(Boolean(props.error));
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [props.error && errorId, props.hint && hintId].filter(Boolean).join(" ") || undefined;
  const row = props.layout === "row";
  return (
    <div
      className={cx(row ? "grid grid-cols-[10.25rem_minmax(0,1fr)] gap-x-4" : "flex flex-col gap-1", props.className)}
    >
      <label htmlFor={id} className={cx("text-ink-2", row && "pt-[5px]")}>
        {props.label}
      </label>
      <div className="flex min-w-0 flex-col gap-1">
        <FieldContext value={{ id, describedBy, invalid: Boolean(props.error) }}>{props.children}</FieldContext>
        {props.error && (
          <p id={errorId} ref={errorElement} className="flex items-start gap-1.5 text-[0.86rem] text-bad">
            <Icon name="warning" className="mt-[3px] size-3.5" />
            <span>{props.error}</span>
          </p>
        )}
        {props.hint && (
          <p id={hintId} className="max-w-[68ch] text-[0.86rem] text-muted">
            {props.hint}
          </p>
        )}
      </div>
    </div>
  );
}
