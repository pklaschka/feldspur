/**
 * A key or key combination as it is printed on the keyboard. A combination shows each key in its own box, inside one
 * `<kbd>` for the whole (as HTML marks up keys pressed together): ⌘ 1, not “⌘1” (Zuri, 20.12.2026). The keys come
 * ready from `commands` (`useCommandInfo().keyParts`), which knows the platform and the keyboard layout.
 */
import type { ReactNode } from "react";
import { cx } from "../cx.ts";
import styles from "./Kbd.module.css";

/**
 * Shows a key or key combination, such as next to a menu entry or in a tooltip: either the keys one by one (`keys`,
 * each gets its own box) or one key as `children`.
 */
export function Kbd(props: { keys?: readonly string[]; children?: ReactNode; className?: string }) {
  const { keys } = props;
  if (keys && keys.length > 1)
    return (
      <kbd className={cx(styles.keyCombination, props.className)}>
        {keys.map((keyLabel) => (
          // A combination never names a key twice.
          <kbd key={keyLabel} className={styles.kbd}>
            {keyLabel}
          </kbd>
        ))}
      </kbd>
    );
  return <kbd className={cx(styles.kbd, props.className)}>{keys ? keys[0] : props.children}</kbd>;
}
