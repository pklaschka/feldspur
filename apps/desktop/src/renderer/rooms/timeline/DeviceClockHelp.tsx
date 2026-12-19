import { Trans, useLingui } from "@lingui/react/macro";
import { useRef } from "react";
import { getHandbookSectionUrl } from "../../../shared/handbook.ts";
import { useErrorToast } from "../../errors/index.ts";
import { usePlatform } from "../../platform/index.ts";
import { IconButton, LinkButton } from "../../ui/index.ts";
import styles from "./DeviceClockHelp.module.css";

/** The handbook's section on syncing clocks (`handbuch/_handbuch-abgleichen.qmd`). */
const SYNC_SECTION = "sec-abgleichen";

/**
 * “Wie funktioniert das?” for the task “Uhren”: a small sheet that floats at its link in the head of the task panel
 * and says in two paragraphs how the clocks are synced, with a link to the handbook's section on it. The link names it by `id`; Esc, its close button and a click
 * elsewhere close it. Opening moves the focus onto the sheet, closing gives it back to the link.
 */
export function DeviceClockHelp({ id }: { id: string }) {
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
      className={styles.deviceClockHelp}
      onToggle={(event) => {
        if (event.newState === "open") help.current?.focus();
      }}
    >
      <header className={styles.head}>
        <h2 id={headingId} className={styles.heading}>
          <Trans comment="Heading of the short explanation of how clocks are synced">So gleichst du die Uhren ab</Trans>
        </h2>
        <IconButton
          icon="close"
          variant="ghost"
          size="sm"
          label={t({
            comment: "Name of the button that closes the explanation of syncing clocks",
            message: "Schließen",
          })}
          onClick={() => help.current?.hidePopover()}
        />
      </header>
      <p>
        <Trans comment="Explanation of syncing clocks, first paragraph. “Referenzuhr” and “Anker” are set bold.">
          Jedes Gerät hat seine eigene Uhr, und keine geht genau. Eine gilt als <b>Referenzuhr</b>, meist der
          Audiorekorder. Jedes andere Gerät braucht einen <b>Anker</b>: einen Moment, der in zwei Quellen vorkommt, etwa
          ein Klatschen oder ein Satz.
        </Trans>
      </p>
      <p>
        <Trans comment="Explanation of syncing clocks, second paragraph">
          Haben beide Geräte Ton, schlägt Feldspur den Anker vor und du hörst nach. Ohne Ton zeigst du den Moment
          selbst. Fertig ist die Aufgabe, wenn bei jedem Gerät eine Abweichung steht oder „Uhr stimmt“.
        </Trans>
      </p>
      <footer className={styles.links}>
        <LinkButton
          onClick={() => platform.openCitationLink(getHandbookSectionUrl(SYNC_SECTION)).catch(showErrorToast)}
        >
          <Trans comment="Link below the explanation of syncing clocks: opens the handbook's section in the browser">
            Im Handbuch weiterlesen
          </Trans>
        </LinkButton>
      </footer>
    </dialog>
  );
}
