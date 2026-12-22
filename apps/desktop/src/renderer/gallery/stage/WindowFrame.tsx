import type { ReactNode } from "react";
import { toCSSVars } from "../../ui/index.ts";
import styles from "./WindowFrame.module.css";

/**
 * The whole app in a frame of the size of a smaller window, so a state can show how a room divides its width there,
 * whatever size the gallery's own window has. What the app lays over the window (dialogs, menus) still measures the
 * real window, so the frame is for states without them.
 *
 * @param props.width Width of the window in pixels.
 * @param props.height Height of the window in pixels.
 */
export function WindowFrame(props: { width: number; height: number; children: ReactNode }) {
  return (
    <div className={styles.windowFrame} style={toCSSVars({ width: props.width, height: props.height })}>
      {props.children}
    </div>
  );
}
