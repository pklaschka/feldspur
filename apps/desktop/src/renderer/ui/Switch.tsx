/**
 * Switch: something is on or off, and the change applies at once (DESIGN.md, “Inputs / Fields”). A checkbox with the
 * role `switch`: the `switch` attribute of HTML is not in Chromium yet (Modern Web Guidance, “switch”), so the look
 * comes from `ui.css`. Where a choice only applies with “Speichern” (save), use `Checkbox`.
 */
import type { ReactNode } from "react";
import { cx } from "./cx.ts";
import { getSharedTooltipProps } from "./SharedTooltip.tsx";
import styles from "./Switch.module.css";

/** Properties of `Switch`. */
export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
  /**
   * What the switch does, in a sentence, for whoever wonders: shown as its tooltip and read
   * out as the description of the switch.
   */
  explanation?: string | undefined;
  /** Id of an element in the page that says more about the switch, such as why it is locked; read out with it. */
  describedBy?: string | undefined;
  /** The label, to the right of the switch. It says what is on when the switch is on. */
  children: ReactNode;
}

/** An on/off switch with its label. */
export function Switch(props: SwitchProps) {
  return (
    <label className={cx(styles.switch, props.className)} {...getSharedTooltipProps(props.explanation)}>
      <input
        type="checkbox"
        // eslint-disable-next-line jsx-a11y/role-has-required-aria-props -- the checkbox states its checked state itself; `aria-checked` on it is not allowed (ARIA in HTML)
        role="switch"
        className={styles.track}
        checked={props.checked}
        disabled={props.disabled}
        // eslint-disable-next-line jsx-a11y/role-supports-aria-props -- `aria-description` is a global attribute (ARIA 1.3), allowed on every role; the rule's table does not know it yet
        aria-description={props.explanation}
        aria-describedby={props.describedBy}
        onChange={(event) => props.onChange(event.target.checked)}
      />
      <span>{props.children}</span>
    </label>
  );
}
