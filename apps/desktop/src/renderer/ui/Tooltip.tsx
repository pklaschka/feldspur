/**
 * Tooltip: a short clarification that appears when someone hovers over a control or focuses it with the keyboard. Built
 * on the platform (Modern Web Guidance, “interest-triggered-tooltips”): the control names the tooltip with
 * `interestfor`, the tooltip is a `popover="hint"`. The browser then handles delay, Esc, hovering over the tooltip
 * itself and the position at the control (anchor positioning in `ui.css`).
 *
 * Only for what can be missed: a tooltip is no place for something a person needs in order to act.
 */
import type { ReactNode, Ref } from "react";
import styles from "./Tooltip.module.css";

/**
 * The tooltip itself, placed directly after its control. With `describes` it gets the role `tooltip`; without, it
 * repeats the control's name (icon-only button) and stays out of the way of screen readers, which would read it twice.
 */
export function Tooltip({
  ref,
  ...props
}: {
  id: string;
  describes?: boolean;
  /** Above its anchor instead of below, where what lies below must stay in sight (the mark over a seek bar). */
  side?: "above";
  /**
   * Esc passes it by and goes to the dialog below at once: for a tooltip a script opens in a dialog (the mark over a
   * seek bar). The browser would otherwise spend the first Esc on it. Whoever opens it closes it as well.
   */
  leavesEscapeToDialog?: boolean;
  /** Left out where a script fills the tooltip (`SharedTooltip`). */
  children?: ReactNode;
  ref?: Ref<HTMLSpanElement>;
}) {
  return (
    <span
      ref={ref}
      id={props.id}
      popover={props.leavesEscapeToDialog ? "manual" : "hint"}
      role={props.describes ? "tooltip" : undefined}
      aria-hidden={props.describes ? undefined : true}
      data-side={props.side}
      className={styles.tooltip}
    >
      {props.children}
    </span>
  );
}

/**
 * Attributes for the control a tooltip belongs to: `<button {...tooltipFor(id)}>`. `describes` is set when the tooltip
 * says more than the control's name; it is then read as its description.
 */
export function getTooltipProps(id: string, describes = false): Record<string, string> {
  // React passes unknown lowercase attributes through; its types do not know `interestfor` yet.
  if (describes) return { interestfor: id, "aria-describedby": id };
  // The browser makes a plain hint the description of its control. Where the hint only repeats the name (and a key
  // that `aria-keyshortcuts` already tells), that would be read twice; an empty description says there is none.
  return { interestfor: id, "aria-description": "" };
}
