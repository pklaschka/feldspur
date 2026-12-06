/**
 * A key or key combination as it is printed on the keyboard (“Strg+Z”, “⌘Z”). The text comes ready from `commands`
 * (`useCommandInfo().keys`), which knows the platform and the keyboard layout.
 */
import type { ReactNode } from "react";
import { cx } from "./cx.ts";

/** Shows a key or key combination, such as next to a menu entry or in a tooltip. */
export function Kbd(props: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={cx(
        "inline-block rounded border border-line-2 bg-panel-2 px-[5px] font-sans text-xs leading-[17px] whitespace-nowrap text-muted",
        props.className,
      )}
    >
      {props.children}
    </kbd>
  );
}
