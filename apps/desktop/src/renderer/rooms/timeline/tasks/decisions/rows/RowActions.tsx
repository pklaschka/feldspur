/**
 * The actions at the end of a row of the list of decision points, and their parts: the links in the accent color, a
 * small button for an action that is no link (“Uhr von … stimmt”), the link “Uhrzeit eintragen” that several kinds of
 * rows offer, and “gerade geöffnet” in place of the actions of the open row. Together because they exist only inside
 * `RowActions` and share its stylesheet.
 */
import { Trans } from "@lingui/react/macro";
import type { ComponentProps, ReactNode } from "react";
import { Button, LinkButton } from "../../../../../ui/index.ts";
import styles from "./RowActions.module.css";

/** The actions at the end of a row, set apart by “·”. */
export function RowActions({ children }: { children: ReactNode }) {
  return <span className={styles.rowActions}>{children}</span>;
}

/** An action of a row: a link in the accent color, underlined only under the pointer. */
export function RowActionLink(props: Omit<ComponentProps<typeof LinkButton>, "className">) {
  return <LinkButton {...props} className={styles.actionLink} />;
}

/** An action of a row that is a button, not a link: small and plain, with room before the next action. */
export function RowActionButton(props: Omit<ComponentProps<typeof Button>, "className" | "size" | "variant">) {
  return <Button {...props} size="sm" variant="ghost" className={styles.actionButton} />;
}

/** “gerade geöffnet” at the end of the row whose decision point the sidebar shows. */
export function OpenMark() {
  return (
    // plain: names a state of the row, neither emphasis nor a remark
    <span className={styles.openMark}>
      <Trans comment="At the end of a row in the list of decision points: this decision point is shown in the sidebar right now">
        gerade geöffnet
      </Trans>
    </span>
  );
}

/** “Uhrzeit eintragen”: opens the dialog that enters a time of day by hand. */
export function EnterTimeLink({ onClick }: { onClick: () => void }) {
  return (
    <RowActionLink aria-haspopup="dialog" onClick={onClick}>
      <Trans comment="Link at the end of a row in the list of decision points: opens the dialog that enters a time of day by hand">
        Uhrzeit eintragen
      </Trans>
    </RowActionLink>
  );
}
