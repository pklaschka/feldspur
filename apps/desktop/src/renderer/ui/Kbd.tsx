/**
 * A key or key combination as it is printed on the keyboard (“Strg+Z”, “⌘Z”). The text comes ready from `commands`
 * (`useCommandInfo().keys`), which knows the platform and the keyboard layout.
 */
import type { ReactNode } from "react";
import { joinClassNames } from "./cx.ts";
import styles from "./Kbd.module.css";

/** Shows a key or key combination, such as next to a menu entry or in a tooltip. */
export function Kbd(props: { children: ReactNode; className?: string }) {
  return <kbd className={joinClassNames(styles.kbd, props.className)}>{props.children}</kbd>;
}
