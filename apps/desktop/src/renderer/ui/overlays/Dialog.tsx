/**
 * Dialog: a question or a form that interrupts and wants an answer before work goes on. Built on the platform (Modern
 * Web Guidance, “dialog”): a native `<dialog>` opened with `showModal()`. The browser then makes the page behind inert,
 * keeps focus inside, closes on Esc and returns focus to where it was. Nothing of that is rebuilt here.
 *
 * Where focus lands on opening is said by the content: the control with `data-autofocus` gets it (the first field of a
 * form, the safe answer of a question that deletes something). Without one, the heading takes it, not the first
 * control: that would be the cross, whose tooltip would then be open as if it were the answer. (`autofocus` on the
 * `<dialog>` itself would say the same, but Chromium still hands focus on to the first control.)
 */
import { useLingui } from "@lingui/react/macro";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { IconButton } from "../buttons/index.ts";
import { cx } from "../cx.ts";
import styles from "./Dialog.module.css";

/** Properties of `Dialog`. */
export interface DialogProps {
  /** Whether the dialog is shown. The caller holds this and sets it to false in `onClose`. */
  open: boolean;
  /** Called when the dialog was left: Esc, a click beside it, the cross. Buttons of the content close by themselves. */
  onClose: () => void;
  /** Heading; it is also the name of the dialog for screen readers. */
  title: ReactNode;
  /** One or two sentences under the heading, read together with the name. */
  description?: ReactNode;
  /**
   * Buttons at the lower right, in a footer with a surface of its own below a line; the one that continues comes last.
   */
  actions?: ReactNode;
  /**
   * A link that explains something about the dialog, at the start of the footer opposite the buttons, such as “Welche
   * Formate gehen?”. Only shown together with `actions`; what the link opens floats at it (`ExplanationPopover`) or is
   * in the content.
   */
  explanationLink?: ReactNode;
  /**
   * `any` (default): Esc or a click beside the dialog. `esc`: Esc only, for forms a stray click should not lose.
   * `none`: only the buttons, for a step that must be answered.
   */
  dismiss?: DialogDismiss;
  /**
   * Width: `sm` for a question, `md` for a form, `wide` for one with its labels beside the fields, `list` for a list
   * whose rows carry a name, a state and a number, `lg` for something to look through.
   */
  size?: keyof typeof SIZES;
  /**
   * For a dialog that is one control, such as the search: no visible heading, no cross, no padding, and it sits in
   * the upper part of the window so its list can grow downwards. The content brings its own layout; `title` still
   * names the dialog. `description`, `actions` and the cross are not shown.
   */
  bare?: boolean;
  /**
   * For content without any control, such as the sheet of all keys: its scrolling part takes the focus (Tab), so the
   * keyboard can scroll what does not fit (WCAG “scrollable region must have keyboard access”).
   */
  isTextOnly?: boolean;
  /**
   * Class for the `<dialog>` itself: the one named after the caller's file. What it usually sets, such as
   * `--content-gap`, is described with examples at `Dialog`.
   */
  className?: string;
  children?: ReactNode;
}

/** The ways a dialog may be left without one of its buttons, each with its value of the attribute `closedby`. */
const CLOSED_BY = {
  /** Esc or a click beside the dialog. */
  any: "any",
  /** Esc only, for forms a stray click should not lose. */
  esc: "closerequest",
  /** Only the buttons, for a step that must be answered. */
  none: "none",
} as const satisfies Record<string, string>;

/** How a dialog may be left without one of its buttons. */
type DialogDismiss = keyof typeof CLOSED_BY;

/** The widths of a dialog, each with its class in `Dialog.module.css`; the usual one needs none. */
const SIZES = {
  /** For a question. */
  sm: styles.small,
  /** For a form: the width of `.dialog` itself. */
  md: undefined,
  /** For a form with its labels beside the fields. */
  wide: styles.wide,
  /** For a list to choose from or to read, each row with a name, a state and a number. */
  list: styles.list,
  /** For something to look through. */
  lg: styles.large,
} as const satisfies Record<string, string | undefined>;

/**
 * A modal dialog with heading, content and buttons. Its caller writes only what differs; these are the usual cases.
 *
 * **Spacing.** The parts of the content are already placed one below the other. The gap between them is
 * `--content-gap`, set in the class named after the caller's file; without it the gap is `--space-3`. The caller needs
 * no element around its content for this.
 *
 * ```tsx
 * <Dialog className={styles.keySheet} …>
 * ```
 *
 * ```css
 * .keySheet {
 *   --content-gap: var(--space-4);
 * }
 * ```
 *
 * **A form.** The button that submits goes in `actions`, outside the form, and finds it by its id. The form is a
 * component of its own that is only there while the dialog is open, so it starts afresh each time. Its fields are laid
 * out through the class of the dialog, the form needs none.
 *
 * ```tsx
 * const formId = useId();
 *
 * <Dialog
 *   className={styles.deviceDate}
 *   actions={
 *     <>
 *       <Button onClick={props.onClose}>Abbrechen</Button>
 *       <Button variant="primary" type="submit" form={formId}>Berichtigen</Button>
 *     </>
 *   }
 *   …
 * >
 *   {props.open && <DateCorrectionForm id={formId} onDone={props.onClose} />}
 * </Dialog>
 * ```
 *
 * ```css
 * .deviceDate {
 *   & form {
 *     display: grid;
 *     grid-template-columns: minmax(0, 1fr);
 *     gap: var(--space-3);
 *     margin-block-start: var(--space-3);
 *   }
 * }
 * ```
 *
 * **A question.** `size="sm"`, the consequences in `description`, and `data-autofocus` on the safe answer. It needs no
 * class.
 *
 * ```tsx
 * <Dialog
 *   size="sm"
 *   title="Einsatz löschen?"
 *   description="Der Einsatz verschwindet aus dem Projekt."
 *   actions={
 *     <>
 *       <Button data-autofocus onClick={leave}>Abbrechen</Button>
 *       <Button variant="primary" onClick={deleteSession}>Einsatz löschen</Button>
 *     </>
 *   }
 *   …
 * />
 * ```
 */
export function Dialog(props: DialogProps) {
  const { open, onClose } = props;
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  // The dialog element is opened and closed by its methods; `open` as an attribute would not make it modal.
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) {
      // React focuses `autoFocus` itself when mounting; the dialog looks for the attribute when it opens.
      const chosen = element.querySelectorAll("[data-autofocus]");
      for (const target of chosen) target.setAttribute("autofocus", "");
      document.getElementById(titleId)?.toggleAttribute("autofocus", chosen.length === 0);
      element.showModal();
    } else if (!open && element.open) {
      element.close();
    }
  }, [open, titleId]);

  return (
    <dialog
      ref={dialog}
      closedby={CLOSED_BY[props.dismiss ?? "any"]}
      aria-labelledby={titleId}
      aria-describedby={props.description && !props.bare ? descriptionId : undefined}
      data-bare={props.bare || undefined}
      className={cx(styles.dialog, SIZES[props.size ?? "md"], props.className)}
      // Also fires when the caller closes it; only a dialog left by the person is reported.
      onClose={() => open && onClose()}
    >
      {props.bare ? (
        <>
          <h1 id={titleId} tabIndex={-1} data-visually-hidden>
            {props.title}
          </h1>
          {props.children}
        </>
      ) : (
        <Framed
          {...props}
          titleId={titleId}
          descriptionId={descriptionId}
          onLeave={() => dialog.current?.requestClose()}
        />
      )}
    </dialog>
  );
}

/** Heading with the cross, the scrolling content and the buttons: what every dialog but a bare one has. */
function Framed(props: DialogProps & { titleId: string; descriptionId: string; onLeave: () => void }) {
  const { t } = useLingui();
  const { titleId, descriptionId } = props;
  return (
    <>
      {/* Plain boxes, not header and footer: outside a section those would be the page's banner and footer. */}
      <div className={styles.header}>
        {/* Focusable only from code: where focus starts when the content marks no control. */}
        <h1 id={titleId} tabIndex={-1} className={styles.title}>
          {props.title}
        </h1>
        {props.dismiss !== "none" && (
          <IconButton
            icon="close"
            size="sm"
            label={t({ comment: "Button with a cross in the corner of a dialog", message: "Schließen" })}
            onClick={props.onLeave}
          />
        )}
      </div>
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a scrolling region without controls takes the focus, or the keyboard could not scroll it */}
      <div className={styles.body} tabIndex={props.isTextOnly ? 0 : undefined}>
        {props.description && (
          <p id={descriptionId} className={styles.description}>
            {props.description}
          </p>
        )}
        {props.children}
      </div>
      {props.actions && (
        <div className={styles.actions}>
          {props.explanationLink && (
            // plain: only places the link the caller gives at the start of the footer; the link says what it is
            <div className={styles.explanationLink}>{props.explanationLink}</div>
          )}
          {props.actions}
        </div>
      )}
    </>
  );
}
