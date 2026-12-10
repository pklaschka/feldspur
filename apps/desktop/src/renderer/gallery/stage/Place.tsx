import type { ReactNode, Ref } from "react";
import styles from "./Place.module.css";

/**
 * A line of text that stands for a place the app lands on, to show it changing its colour for a moment (“settles”).
 *
 * @param props.ref The element, for the hook that lets it settle.
 */
export function Place({ ref, children }: { ref: Ref<HTMLParagraphElement>; children: ReactNode }) {
  return (
    <p ref={ref} className={styles.place}>
      {children}
    </p>
  );
}
