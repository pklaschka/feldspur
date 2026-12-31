/**
 * ExplanationPopover: a small sheet that floats at the link that opens it and answers its question (“Welche Formate
 * gehen?”), without moving anything on the page. Built on the platform (Modern Web Guidance, “popover”): a
 * `<dialog popover="auto">` the link names with `getInvokerProps`, so the browser places it at the link, closes it with
 * Esc and a press elsewhere, and gives the focus back. It also works inside a modal dialog.
 */
import { useLingui } from "@lingui/react/macro";
import { useRef, type ReactNode } from "react";
import { IconButton } from "../buttons/Button.tsx";
import styles from "./ExplanationPopover.module.css";

/** Properties of `ExplanationPopover`. */
export interface ExplanationPopoverProps {
  /** Unique id in the page, by which the link opens the sheet: `getInvokerProps(id, "toggle-popover")`. */
  id: string;
  /** What the sheet lists or explains, such as “Unterstützte Formate”. */
  heading: ReactNode;
  children: ReactNode;
}

/**
 * The sheet with an explanation: heading, close button and text. Place it right beside its link, which stays usable:
 * pressed again, it closes the sheet. Opening moves the focus onto the sheet, so it is read out and Tab goes on inside.
 */
export function ExplanationPopover(props: ExplanationPopoverProps) {
  const { t } = useLingui();
  const popoverRef = useRef<HTMLDialogElement>(null);
  const headingId = `${props.id}-heading`;
  return (
    <dialog
      id={props.id}
      ref={popoverRef}
      popover="auto"
      tabIndex={-1}
      aria-labelledby={headingId}
      className={styles.explanationPopover}
      // The sheet itself, not its close button, whose tooltip would cover the first line.
      onToggle={(event) => {
        if (event.newState === "open") popoverRef.current?.focus();
      }}
    >
      <header className={styles.head}>
        <h2 id={headingId} className={styles.heading}>
          {props.heading}
        </h2>
        <IconButton
          icon="close"
          variant="ghost"
          size="sm"
          label={t({
            comment:
              "Name of the button that closes a small sheet with an explanation, such as the supported file formats",
            message: "Schließen",
          })}
          onClick={() => popoverRef.current?.hidePopover()}
        />
      </header>
      {props.children}
    </dialog>
  );
}
