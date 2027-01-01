/**
 * “Settles” (= „setzt sich“): the one motion with which the UI shows that something has taken its place, such as a
 * clock that was just adopted or details that were just saved. The place turns sage green for a moment and then fades
 * back (`settle.module.css`, duration `--motion-settle`). Whoever wants less motion sees nothing of it; the word next
 * to it (“Gespeichert”) says the same.
 */
import { useEffect, useRef, type RefObject } from "react";
import styles from "./settle.module.css";

/**
 * Lets an element settle every time `on` changes (a save counter, the value just adopted), but not when it first
 * appears. The caller holds the element's ref, so it can use it for more: `const row = useRef(null);
 * useSettle(row, clock); <tr ref={row}>`. A change to `null` settles nothing: nothing new has taken its place.
 *
 * @param element The ref of the element that settles.
 * @param settlesAsItAppears Settles also as the element first appears with `on` other than `null`: a row that comes
 *   back with the clock that was just synced in it.
 */
export function useSettle(element: RefObject<HTMLElement | null>, on: unknown, settlesAsItAppears = false): void {
  const last = useRef(settlesAsItAppears ? null : on);
  // Syncs the animation (a class) with the value: it runs again whenever that changes.
  useEffect(() => {
    if (Object.is(last.current, on)) return;
    last.current = on;
    if (on === null) return;
    const target = element.current;
    if (!target) return;
    // Taking the class away and reading the layout once restarts the animation when it is still running.
    target.classList.remove(styles.settle);
    void target.offsetWidth;
    target.classList.add(styles.settle);
  }, [element, on]);
}
