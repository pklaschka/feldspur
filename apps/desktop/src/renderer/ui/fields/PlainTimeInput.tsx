/**
 * Time field: a time of day typed as digits only, the colon comes by itself (“1030” shows 10:30, with seconds
 * “103045” shows 10:30:45). ↑ and ↓ step by a minute, with Shift by ten. Wherever a time is typed in, so all time
 * fields behave alike. The mask itself is in `apps/desktop/src/shared/plain-time-string.ts`.
 *
 * The value is text. On leaving the field (or Enter) a valid entry is completed (“10” becomes “10:00”) and reported
 * with `onCommit`; an entry that is no time stays as typed and is marked invalid, and nothing is committed.
 */
import { useLingui } from "@lingui/react/macro";
import { useLayoutEffect, useRef, type KeyboardEvent, type RefObject } from "react";
import styles from "./PlainTimeInput.module.css";
import { cx } from "../cx.ts";
import { useFieldAttributes } from "./Field.tsx";
import { FIELD_FRAME } from "./Input.tsx";
import {
  getPlainTimeStringLength,
  maskPlainTimeString,
  normalizePlainTimeString,
  stepPlainTimeString,
} from "../../../shared/plain-time-string.ts";

/** Properties of `PlainTimeInput`. */
export interface PlainTimeInputProps {
  value: string;
  onChange: (value: string) => void;
  /**
   * On leaving or Enter with a valid time, completed to “hh:mm” or “hh:mm:ss”; an emptied field reports "". Where it
   * returns the promise of a save, a failed one lets the same time be committed again; the caller shows the error.
   */
  onCommit?: (value: string) => void | Promise<unknown>;
  /** Gets a key before the field does; where it prevents the default, the field leaves the key alone. */
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
  /** The field's element, for a caller that puts the focus into it. */
  ref?: RefObject<HTMLInputElement | null>;
  /** Seconds allowed (“hh:mm:ss”). */
  seconds?: boolean;
  disabled?: boolean;
  /** Name for screen readers when the field does not sit in a `Field`. */
  "aria-label"?: string;
  /** In a dialog: this field gets the focus when the dialog opens (`Dialog`). */
  "data-autofocus"?: boolean;
  className?: string;
}

/** With Shift, ↑ and ↓ step by this many minutes instead of one. */
const FAR_STEP_MINUTES = 10;

/** A field for a time of day with a mask. */
export function PlainTimeInput(props: PlainTimeInputProps) {
  const { t } = useLingui();
  const { value, onChange, onCommit, onKeyDown, seconds, className, ref, ...rest } = props;
  const plainTimeStringOptions = { seconds: seconds ?? false };
  const valid = normalizePlainTimeString(value, plainTimeStringOptions) !== null;
  const field = useFieldAttributes({ "aria-invalid": !valid || undefined });
  const { inputRef, caretRef } = useCaretAfterMask(value, ref);
  const { commit, forgetReportedTime } = useTimeReport({ value, plainTimeStringOptions, onChange, onCommit });
  const stepTime = (event: KeyboardEvent<HTMLInputElement>) => {
    event.preventDefault();
    forgetReportedTime();
    const stepMinutes = event.shiftKey ? FAR_STEP_MINUTES : 1;
    onChange(stepPlainTimeString(value, event.key === "ArrowUp" ? stepMinutes : -stepMinutes, plainTimeStringOptions));
  };
  return (
    <input
      {...rest}
      {...field}
      aria-invalid={!valid || field["aria-invalid"] || undefined}
      ref={inputRef}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      data-seconds={seconds || undefined}
      className={cx(FIELD_FRAME, styles.plainTimeInput, className)}
      placeholder={
        seconds
          ? t({ comment: "Placeholder of a time field: hours, minutes, seconds", message: "hh:mm:ss" })
          : t({ comment: "Placeholder of a time field: hours, minutes", message: "hh:mm" })
      }
      maxLength={getPlainTimeStringLength(plainTimeStringOptions) + 1}
      value={value}
      onChange={(event) => {
        const element = event.target;
        const masked = maskPlainTimeString(
          element.value,
          element.selectionStart ?? element.value.length,
          plainTimeStringOptions,
        );
        caretRef.current = masked.caret;
        forgetReportedTime();
        onChange(masked.value);
      }}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (event.defaultPrevented) return;
        // Enter of an input method (IME) only confirms its suggestion.
        if (event.key === "Enter" && !event.nativeEvent.isComposing) {
          // Enter completes and reports the time like leaving the field does, but focus stays: a field that let go of
          // it would drop keyboard and screen reader at the start of the page. Inside a form Enter also submits it.
          commit();
        } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
          stepTime(event);
        }
      }}
      onBlur={commit}
    />
  );
}

/**
 * Reports the time in the field, completed, and each time only once: what Enter reported, leaving the field afterwards
 * does not report again.
 *
 * @returns `commit` reports the time, and does nothing where the entry is none; `forgetReportedTime` says that the
 * value changes, so whatever is in the field next is reported again.
 */
function useTimeReport(
  field: Pick<PlainTimeInputProps, "value" | "onChange" | "onCommit"> & {
    plainTimeStringOptions: { seconds: boolean };
  },
) {
  const { value, plainTimeStringOptions, onChange, onCommit } = field;
  const reportedTimeRef = useRef<string | null>(null);
  const commit = () => {
    const normalized = normalizePlainTimeString(value, plainTimeStringOptions);
    if (normalized === null) return; // no time: leave it and mark it, commit nothing
    if (normalized === value && normalized === reportedTimeRef.current) return;
    reportedTimeRef.current = normalized;
    onChange(normalized);
    Promise.resolve(onCommit?.(normalized)).catch(() => {
      if (reportedTimeRef.current === normalized) reportedTimeRef.current = null;
    });
  };
  const forgetReportedTime = () => {
    reportedTimeRef.current = null;
  };
  return { commit, forgetReportedTime };
}

/**
 * Puts the caret where the typing happened after the mask changed the value, instead of at the end.
 *
 * @param callerRef The ref the caller gave for the field; without one the field gets its own.
 * @returns The ref for the field, and `caretRef`: set its `current` to the caret's place before the value changes
 *   (`null`: nothing to do).
 */
function useCaretAfterMask(value: string, callerRef: RefObject<HTMLInputElement | null> | undefined) {
  const ownRef = useRef<HTMLInputElement>(null);
  const inputRef = callerRef ?? ownRef;
  const caretRef = useRef<number | null>(null);
  // Syncs the caret of the field with the masked value before the page is painted, so it does not jump to the end.
  useLayoutEffect(() => {
    if (caretRef.current === null || document.activeElement !== inputRef.current) return;
    inputRef.current!.setSelectionRange(caretRef.current, caretRef.current);
    caretRef.current = null;
  }, [value, inputRef]);
  return { inputRef, caretRef };
}
