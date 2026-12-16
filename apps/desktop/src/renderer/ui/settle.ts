/**
 * “Settles” (= „setzt sich“): the one motion with which the UI shows that something has taken its place, such as a
 * clock that was just adopted or details that were just saved. The place lies sage green for a moment and then lets
 * go (`settle.module.css`, duration `--motion-settle`). Whoever wants less motion sees nothing of it; the word
 * next to it (“Gespeichert”) says the same.
 */
import { useEffect, useRef, type RefObject } from "react";
import styles from "./settle.module.css";

/**
 * Lets an element settle every time `on` changes (a save counter, the value just adopted), but not when it first
 * appears: `<tr ref={useSettle(clock)}>`. A change to `null` settles nothing: nothing new has taken its place.
 *
 * @param settlesAsItAppears Settles also as the element first appears with `on` other than `null`: a row that comes
 *   back with the clock that was just synced in it.
 */
export function useSettle<T extends HTMLElement>(on: unknown, settlesAsItAppears = false): RefObject<T | null> {
  const element = useRef<T>(null);
  const last = useRef(settlesAsItAppears ? null : on);
  useEffect(() => {
    if (Object.is(last.current, on)) return;
    last.current = on;
    if (on === null) return;
    const target = element.current;
    if (!target) return;
    // Taking the class away and reading the layout once starts the animation anew when it is still running.
    target.classList.remove(styles.settle);
    void target.offsetWidth;
    target.classList.add(styles.settle);
  }, [on]);
  return element;
}
