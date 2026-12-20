/**
 * Lightbox (= „Groß ansehen“): one picture or video as large as the window allows, above everything else. Built on the
 * platform like `Dialog` (Modern Web Guidance, “dialog”): a native `<dialog>` opened with `showModal()`, so the page
 * behind is inert, Esc closes it and the focus goes back to where it was. What it shows comes as `children`, so the
 * caller can lay a magnifier over a picture (`ui/Magnifier`, once it exists, wraps the `<img>`) or hand in a video it
 * keeps in step with the playhead.
 */
import { useLingui } from "@lingui/react/macro";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { IconButton } from "./Button.tsx";
import styles from "./Lightbox.module.css";

/** Properties of `Lightbox`. */
export interface LightboxProps {
  /** Whether it is shown. The caller holds this and sets it to false in `onClose`. */
  open: boolean;
  /** Called when it was left: Esc, a click beside the picture, the cross. */
  onClose: () => void;
  /** What is shown, such as the file's short label and name; the heading and the name for screen readers. */
  title: ReactNode;
  /** The picture or video, which fills the room below the heading and keeps its proportions. */
  children: ReactNode;
}

/**
 * A picture or video shown large above the page (“Groß ansehen”): a heading with the cross, below it the content as
 * large as the window allows. Esc, a click beside it and the cross close it; the focus then goes back to the control
 * that opened it. Opening moves the focus to the heading.
 */
export function Lightbox(props: LightboxProps) {
  const { open, onClose } = props;
  const { t } = useLingui();
  const lightbox = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const element = lightbox.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    else if (!open && element.open) element.close();
  }, [open]);
  return (
    <dialog
      ref={lightbox}
      closedby="any"
      aria-labelledby={titleId}
      className={styles.lightbox}
      // Also fires when the caller closes it; only a lightbox left by the person is reported.
      onClose={() => open && onClose()}
    >
      <div className={styles.header}>
        {/* Where the focus starts: not the cross, whose tooltip would then stand open. */}
        <h1 id={titleId} tabIndex={-1} autoFocus className={styles.title}>
          {props.title}
        </h1>
        <IconButton
          icon="close"
          size="sm"
          label={t({ comment: "Button with a cross in the corner of a picture shown large", message: "Schließen" })}
          onClick={() => lightbox.current?.requestClose()}
        />
      </div>
      {open && <div className={styles.content}>{props.children}</div>}
    </dialog>
  );
}
