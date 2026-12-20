import { Trans, useLingui } from "@lingui/react/macro";
import { useRef, type ReactNode } from "react";
import { getHandbookSectionUrl } from "../../../shared/handbook.ts";
import { useErrorToast } from "../../errors/index.ts";
import { usePlatform } from "../../platform/index.ts";
import { IconButton, LinkButton } from "../../ui/index.ts";
import styles from "./TaskHelp.module.css";

/** Properties of `TaskHelp`. */
export interface TaskHelpProps {
  /** The id the link “Wie funktioniert das?” names (`TaskPanelHeader` gives it to the task's help). */
  id: string;
  /** The heading of the sheet, such as “So gleichst du die Uhren ab”. */
  heading: ReactNode;
  /** The handbook's section the link at the foot opens, as an anchor like `sec-abgleichen`. */
  handbookSection: string;
  /** The explanation: a few `<p>`. */
  children: ReactNode;
}

/**
 * “Wie funktioniert das?” of a task in the task panel: a small sheet that floats at its link in the head of the task
 * panel and explains the task in a few paragraphs, with a link to the handbook's section on it. Each task wraps it
 * with its own words (`DeviceClockHelp`, `DecisionsHelp`). The link names it by `id`; Esc, its close button and a
 * click elsewhere close it. Opening moves the focus onto the sheet, closing gives it back to the link.
 */
export function TaskHelp({ id, heading, handbookSection, children }: TaskHelpProps) {
  const { t } = useLingui();
  const platform = usePlatform();
  const showErrorToast = useErrorToast();
  const help = useRef<HTMLDialogElement>(null);
  const headingId = `${id}-heading`;
  return (
    <dialog
      id={id}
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
          {heading}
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
      {children}
      <footer className={styles.links}>
        <LinkButton
          onClick={() => platform.openCitationLink(getHandbookSectionUrl(handbookSection)).catch(showErrorToast)}
        >
          <Trans comment="Link below the short explanation of a task of the time axis: opens the handbook's section on it in the browser">
            Im Handbuch weiterlesen
          </Trans>
        </LinkButton>
      </footer>
    </dialog>
  );
}
