import { Trans, useLingui } from "@lingui/react/macro";
import { useRef, type ReactNode } from "react";
import { getHandbookSectionUrl } from "../../../../../shared/handbook.ts";
import { useErrorToast } from "../../../../errors/index.ts";
import { usePlatform } from "../../../../platform/index.ts";
import { IconButton, LinkButton } from "../../../../ui/index.ts";
import styles from "./TaskHelp.module.css";

/** Properties of `TaskHelp`. */
export interface TaskHelpProps {
  /** The id the link “Wie funktioniert das?” names the sheet by (`TaskPanelHeader` gives it). */
  id: string;
  /** The sheet's heading, such as “So gleichst du die Uhren ab”. */
  heading: ReactNode;
  /** The handbook's section to read on in: its anchor, such as `sec-abgleichen`. */
  handbookSection: string;
  /** The explanation: a few paragraphs (`<p>`). */
  children: ReactNode;
}

/**
 * The sheet behind “Wie funktioniert das?” of a task of the task panel: a heading, a few paragraphs and the link “Im
 * Handbuch weiterlesen” to the handbook's section on the task. It floats at its link in the head of the task panel,
 * which names it by `id`; Esc, its close button and a click elsewhere close it. Opening moves the focus onto the
 * sheet, closing gives it back to the link. Each task wraps it with its own text (`DeviceClockHelp`, `DiaryHelp`).
 */
export function TaskHelp(props: TaskHelpProps) {
  const { t } = useLingui();
  const platform = usePlatform();
  const showErrorToast = useErrorToast();
  const help = useRef<HTMLDialogElement>(null);
  const headingId = `${props.id}-heading`;
  return (
    <dialog
      id={props.id}
      ref={help}
      popover="auto"
      tabIndex={-1}
      aria-labelledby={headingId}
      className={styles.taskHelp}
      onToggle={(event) => {
        if (event.newState === "open") help.current?.focus();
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
            comment: "Name of the button that closes the short explanation of a task of the time axis",
            message: "Schließen",
          })}
          onClick={() => help.current?.hidePopover()}
        />
      </header>
      {props.children}
      <footer className={styles.links}>
        <LinkButton
          onClick={() => platform.openCitationLink(getHandbookSectionUrl(props.handbookSection)).catch(showErrorToast)}
        >
          <Trans comment="Link below the short explanation of a task of the time axis: opens the handbook's section in the browser">
            Im Handbuch weiterlesen
          </Trans>
        </LinkButton>
      </footer>
    </dialog>
  );
}
