/**
 * The date field of a session that has no date of its own yet: the date follows the material, and the empty field says
 * so. Shared by the header of a session just created (`NewSessionFields`) and the form for the first session
 * (`NewSessionForm`).
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useId, useState, type ChangeEvent, type ComponentProps, type FocusEvent } from "react";
import { getTooltipProps, TextInput, Tooltip } from "../../ui/index.ts";
import styles from "./OptionalSessionDateInput.module.css";

/** Properties of `OptionalSessionDateInput`: those of `TextInput` but for its `type`, and what an empty field says. */
interface OptionalSessionDateInputProps extends Omit<ComponentProps<typeof TextInput>, "type" | "onBlur"> {
  emptyText: string;
  onIsHalfTypedChange: (isHalfTyped: boolean) => void;
}

/**
 * A date field that may stay empty because Feldspur reads the date from the collected files. While it is empty and
 * not focused, it shows `emptyText` in place of a value (a date input has no placeholder of its own); a tooltip tells
 * that the date can be typed all the same. It works as a controlled field (`value`) and as one read from its form
 * (`defaultValue`, `name`).
 *
 * A date typed only in part (“12.09.” without a year) has no value for the browser, like an empty field. So that it is
 * not taken for one, the field keeps showing it and reports it (`onIsHalfTypedChange`), as it is left and as its form
 * is checked (`checkValidity`); the form then shows `HalfTypedDateError` and does not send.
 *
 * @param props Everything `TextInput` takes except its `type`, and `emptyText`: the words in the empty field, such as
 * “Datum: aus dem Material” where there is no label beside it.
 * @param props.onIsHalfTypedChange Says whether the field holds only a part of a date.
 */
export function OptionalSessionDateInput(props: OptionalSessionDateInputProps) {
  const { t } = useLingui();
  const tooltipId = useId();
  const { emptyText, onChange, onIsHalfTypedChange, ...inputProps } = props;
  const [isDateEmpty, setIsDateEmpty] = useState(!(props.value ?? props.defaultValue));
  const updateIsDateEmptyOnChange = (event: ChangeEvent<HTMLInputElement>) => {
    setIsDateEmpty(event.currentTarget.value === "");
    if (event.currentTarget.value !== "") onIsHalfTypedChange(false);
    onChange?.(event);
  };
  // A part of a date changes no value, so no change is reported while it is typed.
  const reportHalfTyped = (event: FocusEvent<HTMLInputElement>) => {
    const { value, validity } = event.currentTarget;
    setIsDateEmpty(value === "" && !validity.badInput);
    onIsHalfTypedChange(validity.badInput);
  };
  return (
    <span className={styles.optionalSessionDateInput}>
      <TextInput
        {...inputProps}
        type="date"
        onChange={updateIsDateEmptyOnChange}
        onBlur={reportHalfTyped}
        onInvalid={() => onIsHalfTypedChange(true)}
        {...getTooltipProps(tooltipId, true)}
      />
      {/* Only a picture of a placeholder over the empty field: name and tooltip say the same to a screen reader. */}
      {isDateEmpty && (
        <span className={styles.emptyText} aria-hidden="true">
          {emptyText}
        </span>
      )}
      <Tooltip id={tooltipId} describes>
        {t`Feldspur liest das Datum aus dem Material. Du kannst es hier schon eintragen.`}
      </Tooltip>
    </span>
  );
}

/** What a form says while its date is typed only in part. */
export function HalfTypedDateError() {
  return (
    <Trans comment="New session: error at the field “Datum” when only a part of a date is typed, such as day and month without a year">
      Das Datum ist nicht vollständig. Trag Tag, Monat und Jahr ein oder lass das Feld leer.
    </Trans>
  );
}
