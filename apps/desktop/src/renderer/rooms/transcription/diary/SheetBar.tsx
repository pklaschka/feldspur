/**
 * The line above a sheet of the room “Transkription”: the diary transcription sheet, the photo subject sheet and the
 * sheet of a file kept as context.
 */
import type { SourceKind } from "@feldspur/core";
import type { ReactNode } from "react";
import styles from "./SheetBar.module.css";

/** Properties of `SheetBar`. */
export interface SheetBarProps {
  /** The short label of what is open (“T-02”, “K 2”). */
  label: string;
  /** Whose colour the label has: that of the diary, of photos, or for a context item that of other files. */
  labelColorSourceKind: SourceKind;
  /** The time of day it is about (“10:56”), shown large in front; `null` without one. */
  plainTimeString: string | null;
  /** What is open, in words (“Eintrag 2 von 3”, “Kontext”). */
  title: ReactNode;
  /** What the time is and what it refers to, or “ohne Uhrzeit”. */
  detail: ReactNode;
  /** What stands at the right end: the switch, a link. */
  children?: ReactNode;
}

/**
 * The line above a sheet of the room “Transkription”: in front the time of day, large, beside it on two lines the short
 * label with what is open as a heading and a detail, and at the right end whatever the sheet offers there.
 */
export function SheetBar(props: SheetBarProps) {
  return (
    <div className={styles.sheetBar}>
      {props.plainTimeString !== null && (
        <strong className={styles.plainTime}>
          <time dateTime={props.plainTimeString}>{props.plainTimeString}</time>
        </strong>
      )}
      <div className={styles.name}>
        <b className={styles.label} data-kind={props.labelColorSourceKind}>
          {props.label}
        </b>
        <h3 className={styles.title}>{props.title}</h3>
        <span className={styles.detail}>{props.detail}</span>
      </div>
      <span className={styles.actions}>{props.children}</span>
    </div>
  );
}
