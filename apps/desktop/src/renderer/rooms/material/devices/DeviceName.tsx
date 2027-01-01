/**
 * A device's name in the head of its sheet: text that turns into a field while the device is renamed.
 */
import { useLingui } from "@lingui/react/macro";
import { useEffect, useRef, type KeyboardEvent } from "react";
import { TextInput } from "../../../ui/index.ts";
import styles from "./DeviceName.module.css";

/**
 * The name of a device, or, while `renaming`, a text field in its place: Enter or leaving the field hands the new
 * name to `onDone`, Esc and a name left empty or unchanged hand over `null`. The caller holds `renaming` and saves.
 * After Enter or Esc focus goes to the name, so the keyboard stays where it was.
 */
export function DeviceName(props: { deviceLabel: string; renaming: boolean; onDone: (name: string | null) => void }) {
  const { t } = useLingui();
  const { deviceLabel, renaming } = props;
  const text = useRef<HTMLSpanElement>(null);
  // Set when a key ended the renaming: the field is gone then, and focus needs a place.
  const byKey = useRef(false);
  // Syncs the focus with the end of renaming: the name takes it over from the field that is gone.
  useEffect(() => {
    if (renaming || !byKey.current) return;
    byKey.current = false;
    text.current?.focus();
  }, [renaming]);
  const finish = (typed: string | null) => {
    const next = typed?.trim();
    props.onDone(next && next !== deviceLabel ? next : null);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key !== "Enter" && event.key !== "Escape") return;
    event.preventDefault();
    byKey.current = true;
    finish(event.key === "Enter" ? event.currentTarget.value : null);
  };
  if (!renaming) {
    return (
      // plain: the heading around it says what it is; this only takes the focus after renaming
      <span ref={text} tabIndex={-1} className={styles.deviceName}>
        {deviceLabel}
      </span>
    );
  }
  return (
    <>
      {/* The sheet keeps its name while the name is a field. */}
      <span data-visually-hidden>{deviceLabel}</span>
      <TextInput
        // eslint-disable-next-line jsx-a11y/no-autofocus -- the field appears because the person chose to rename
        autoFocus
        aria-label={t({
          comment: "Name of the text field that replaces a device's name while renaming",
          message: "Name des Geräts",
        })}
        className={styles.renaming}
        defaultValue={deviceLabel}
        onFocus={(event) => event.currentTarget.select()}
        onKeyDown={onKeyDown}
        // A field that goes because of a key has already finished.
        onBlur={(event) => !byKey.current && finish(event.currentTarget.value)}
      />
    </>
  );
}
