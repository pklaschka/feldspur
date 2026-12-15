import type { CSSProperties } from "react";

/**
 * Hands values that only the script knows to the stylesheet, as CSS variables on one element:
 * `style={toCSSVars({ from: "12%" })}` sets `--from`. The script says *what* (a share of the axis, a width the person
 * dragged), the CSS Module says what that means for the layout and what holds without it (`var(--from, 0%)`). An
 * inline style therefore never names a CSS property itself.
 *
 * @param vars Name without the two dashes, spelled as in the stylesheet (`"track-count"`; the type refuses capitals, so
 *   `trackCount` cannot silently set a variable no rule reads), and the value; a number is taken as pixels, so a plain
 *   count goes in as a string (`String(trackCount)`). `undefined` leaves the variable unset, so the stylesheet's own
 *   value applies.
 */
export function toCSSVars(vars: { [name: Lowercase<string>]: string | number | undefined }): CSSProperties {
  const style: Record<string, string> = {};
  for (const [name, value] of Object.entries(vars)) {
    if (value !== undefined) style[`--${name}`] = typeof value === "number" ? `${value}px` : value;
  }
  return style;
}
