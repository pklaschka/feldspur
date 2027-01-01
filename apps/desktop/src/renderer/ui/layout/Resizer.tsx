/**
 * Resizer (= „Griff zum Ziehen“): the edge between a side panel and the rest, to make the panel wider or narrower.
 * Drag it, or focus it and use ← → (with Shift in larger steps), Home and End for narrowest and widest; a double
 * click sets the width back.
 *
 * It is a focusable `separator` with a value, the role the platform has for exactly this. The width itself belongs to
 * whoever lays out the panels: they hold it, pass it in and remember it.
 */
import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { OWN_ARROW_KEYS_PROPS } from "../../commands/index.ts";
import { cx } from "../cx.ts";
import styles from "./Resizer.module.css";

/** Properties of `Resizer`. */
export interface ResizerProps {
  /** Says what is resized (“Breite der Einsatzliste”). */
  label: string;
  /** Width of the panel in CSS pixels. */
  value: number;
  min: number;
  max: number;
  /** Width a double click returns to. */
  initial: number;
  onChange: (width: number) => void;
  /** Side of the handle the panel lies on: with `end`, dragging to the left widens it. */
  panel: PanelSide;
  className?: string;
}

/**
 * The sides of the handle a panel can lie on, each with the direction of the pointer (along the x axis) that widens
 * the panel.
 */
const PANEL_SIDE_DIRECTIONS = {
  /** The panel lies before the handle (left): dragging right widens it. */
  start: 1,
  /** The panel lies after the handle (right): dragging left widens it. */
  end: -1,
} as const satisfies Record<string, number>;

/** The side of the handle the panel lies on. */
type PanelSide = keyof typeof PANEL_SIDE_DIRECTIONS;

/** How far one press of an arrow key moves the edge, and with Shift. */
const ARROW_KEY_STEP_PX = 16;
const LARGE_ARROW_KEY_STEP_PX = 64;

/** The handle on the edge of a side panel. Lay it out between the panel and its neighbour; it takes no width. */
export function Resizer(props: ResizerProps) {
  const { value, min, max } = props;
  const [dragStart, setDragStart] = useState<{ x: number; width: number } | null>(null);
  const direction = PANEL_SIDE_DIRECTIONS[props.panel];
  const setWidth = (width: number) => {
    const clampedWidth = Math.round(Math.max(min, Math.min(max, width)));
    if (clampedWidth !== value) props.onChange(clampedWidth);
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    // Otherwise dragging would select the text it passes over.
    event.preventDefault();
    event.currentTarget.focus();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragStart({ x: event.clientX, width: value });
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? LARGE_ARROW_KEY_STEP_PX : ARROW_KEY_STEP_PX;
    if (event.key === "ArrowLeft") setWidth(value - direction * step);
    else if (event.key === "ArrowRight") setWidth(value + direction * step);
    else if (event.key === "Home") setWidth(min);
    else if (event.key === "End") setWidth(max);
    else return;
    event.preventDefault();
  };

  return (
    <div className={cx(styles.resizer, props.className)}>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={props.label}
        aria-valuenow={value}
        aria-valuemin={min}
        aria-valuemax={max}
        tabIndex={0}
        data-dragging={dragStart !== null || undefined}
        className={styles.handle}
        {...OWN_ARROW_KEYS_PROPS}
        onPointerDown={onPointerDown}
        onPointerMove={(event) => dragStart && setWidth(dragStart.width + direction * (event.clientX - dragStart.x))}
        onPointerUp={() => setDragStart(null)}
        onPointerCancel={() => setDragStart(null)}
        // Capture can also end without a release, such as when the window loses the pointer.
        onLostPointerCapture={() => setDragStart(null)}
        onDoubleClick={() => setWidth(props.initial)}
        onKeyDown={onKeyDown}
      />
    </div>
  );
}
