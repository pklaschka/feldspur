import type { MessageDescriptor } from "@lingui/core";
import { useLingui } from "@lingui/react/macro";
import { useEffect, useRef, type ReactNode } from "react";
import { useLeaveTextFieldCommand } from "../../../commands/index.ts";
import { cx } from "../../../ui/index.ts";
import { TRANSCRIPTION_COMMANDS } from "../commands.ts";
import styles from "./TextFieldGroup.module.css";

/** Properties of `TextFieldGroup`. */
export interface TextFieldGroupProps {
  /** Name of the group, read out only, also when Esc has led to it. */
  label: MessageDescriptor;
  className?: string;
  /** Opening the group gives it the keyboard focus if nothing else has it: for a sheet none of whose fields takes it. */
  takesLostFocusOnOpening?: boolean;
  children: ReactNode;
}

/**
 * The half of a sheet one types in, with its text fields and the buttons that go with them. Esc in one of its text
 * fields leads out of the field to the group (command `leaveTextField`): what was typed is saved, the keys of the sheet
 * work again, and Tab leads back in.
 */
export function TextFieldGroup(props: TextFieldGroupProps) {
  const { t } = useLingui();
  const groupRef = useRef<HTMLDivElement>(null);
  const takesLostFocus = props.takesLostFocusOnOpening ?? false;
  const textFieldsAreaProps = useLeaveTextFieldCommand(TRANSCRIPTION_COMMANDS.leaveTextField);
  // Syncs the keyboard focus (the page, outside React) with the group that just opened: what had the focus went with
  // the sheet before. Where it is still on something, such as “Rückgängig” in the header, it stays there.
  useEffect(() => {
    const isFocusLost = document.activeElement === null || document.activeElement === document.body;
    if (takesLostFocus && isFocusLost) groupRef.current?.focus({ preventScroll: true });
  }, [takesLostFocus]);
  return (
    // `role="group"`, not `<fieldset>` (it holds more than fields: links, buttons, the save status) and not `<section>`
    // (a named section is a landmark; one per sheet would clutter the list of regions).
    <div
      {...textFieldsAreaProps}
      ref={groupRef}
      role="group"
      aria-label={t(props.label)}
      className={cx(styles.textFieldGroup, props.className)}
    >
      {props.children}
    </div>
  );
}
