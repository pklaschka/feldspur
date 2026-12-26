/**
 * The date field of a session that has no date of its own yet: the date follows the material, and the empty field says
 * so. Shared by the header of a session just created (`NewSessionFields`) and the form for the first session
 * (`NewSessionForm`).
 */
import { useLingui } from "@lingui/react/macro";
import { useId, useState, type ChangeEvent, type ComponentProps } from "react";
import { getTooltipProps, TextInput, Tooltip } from "../ui/index.ts";
import styles from "./DateFromMaterialInput.module.css";

/**
 * A date field that may stay empty because Feldspur reads the date from the collected files. While it is empty and
 * not focused, it shows `emptyText` in place of a value (a date input has no placeholder of its own); a tooltip tells
 * that the date can be typed all the same. It works as a controlled field (`value`) and as one read from its form
 * (`defaultValue`, `name`).
 *
 * @param props Everything `TextInput` takes except its `type`, and `emptyText`: the words in the empty field, such as
 *   “Datum: aus dem Material” where no label stands beside it.
 */
export function DateFromMaterialInput(props: Omit<ComponentProps<typeof TextInput>, "type"> & { emptyText: string }) {
  const { t } = useLingui();
  const tooltipId = useId();
  const { emptyText, onChange, ...inputProps } = props;
  const [isDateEmpty, setIsDateEmpty] = useState(!(props.value ?? props.defaultValue));
  const noteDateChange = (event: ChangeEvent<HTMLInputElement>) => {
    setIsDateEmpty(event.currentTarget.value === "");
    onChange?.(event);
  };
  return (
    <span className={styles.dateFromMaterialInput}>
      <TextInput {...inputProps} type="date" onChange={noteDateChange} {...getTooltipProps(tooltipId, true)} />
      {/* Only a picture of a placeholder over the empty field: name and tooltip say the same to a screen reader. */}
      {isDateEmpty && (
        <span className={styles.emptyText} aria-hidden>
          {emptyText}
        </span>
      )}
      <Tooltip id={tooltipId} describes>
        {t`Feldspur liest das Datum aus dem Material. Du kannst es hier schon eintragen.`}
      </Tooltip>
    </span>
  );
}
