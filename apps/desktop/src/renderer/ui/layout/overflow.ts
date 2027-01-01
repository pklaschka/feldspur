/**
 * Tells whether a box of fixed height really scrolls at the moment. Used by `ScrollList` and `Table`: only a box that
 * scrolls is a stop for the keyboard (in order to scroll it); one whose content fits would be a stop with nothing to
 * do, which costs keyboard and screen reader users a key press each time. `UnfoldableText` learns from it whether its
 * text is cut.
 */
import { useEffect, useRef, useState, type RefObject } from "react";

/** A ref for the scrolling box and whether its content is higher than the box. */
export function useOverflows<T extends HTMLElement>(): [RefObject<T | null>, boolean] {
  const box = useRef<T>(null);
  const [overflows, setOverflows] = useState(false);
  // After every render, because rows come and go without the box itself changing its size.
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const measure = () => setOverflows(element.scrollHeight > element.clientHeight + 1);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    for (const child of element.children) observer.observe(child);
    return () => observer.disconnect();
  });
  return [box, overflows];
}
