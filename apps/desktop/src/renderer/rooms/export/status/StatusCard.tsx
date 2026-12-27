/**
 * The frame of the card in the right column of the room “Ausgabe”, and the small parts its cards are made of. One
 * card stands there at a time and says how the export of the session stands; which one, the room's state decides.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import type { ReactNode, Ref } from "react";
import { Button, Caption, cx, IconButton, Sheet } from "../../../ui/index.ts";
import styles from "./StatusCard.module.css";

/** How a card looks, each with its class in `StatusCard.module.css`. */
const STATUS_CARD_TONES = {
  /** A sheet like any other. */
  plain: undefined,
  /** The export waits for a decision: a border in the warning colour. */
  warn: styles.warn,
  /** The export failed: a border in the bad colour. */
  bad: styles.bad,
} as const satisfies Record<string, string | undefined>;

/**
 * The card in the right column of the room “Ausgabe”: a sheet with a heading (`<h2>`, optionally a badge beside it)
 * and the card's content below. The heading takes the focus when the room moves it there after an export starts or
 * ends (`headingRef`, `tabIndex={-1}`).
 *
 * @param props.role `alert` for a card that reports a failure or asks for a decision; it is read out when it appears.
 * @param props.onDismiss Shows a cross at the top right that closes the card's state: only for “Der Ordner steht.”
 *   after an export into another folder. A card that asks what to do next closes with the last of its actions
 *   instead (`DismissOutcomeButton`).
 */
export function StatusCard({
  heading,
  badge,
  tone,
  className,
  role,
  headingRef,
  onDismiss,
  children,
}: {
  heading: ReactNode;
  badge?: ReactNode;
  tone?: keyof typeof STATUS_CARD_TONES;
  /** A class of the card that uses this frame, for what only that card looks like. */
  className?: string;
  // union: the one ARIA role a card can take
  role?: "alert";
  headingRef?: Ref<HTMLHeadingElement>;
  onDismiss?: () => void;
  children: ReactNode;
}) {
  const { t } = useLingui();
  return (
    <Sheet className={cx(STATUS_CARD_TONES[tone ?? "plain"], className)} sectionProps={{ role }}>
      <div className={styles.statusCard}>
        <header className={styles.header}>
          <h2 ref={headingRef} tabIndex={-1} className={styles.heading}>
            {heading}
          </h2>
          {badge}
          {onDismiss && (
            <IconButton
              icon="close"
              size="sm"
              variant="ghost"
              label={t({
                comment: "Room “Ausgabe”: closes the card about a finished export into another folder",
                message: "Schließen",
              })}
              className={styles.dismiss}
              onClick={onDismiss}
            />
          )}
        </header>
        {children}
      </div>
    </Sheet>
  );
}

/** A paragraph of a status card in the small, muted type: what explains, below what counts. */
export function StatusCardNote(props: { className?: string; children: ReactNode }) {
  return <p className={cx(styles.note, props.className)}>{props.children}</p>;
}

/**
 * A section of a status card with a small heading (`<h3>`, “Montage-ID dieses Stands”, “Seitdem geändert”) and what
 * follows it.
 *
 * @param props.captionDetail Stands behind the heading in the same line, set off with a dot; not part of the heading.
 */
export function StatusCardSection(props: { caption: ReactNode; captionDetail?: ReactNode; children: ReactNode }) {
  return (
    <section className={styles.section}>
      <header className={styles.sectionHeader}>
        <Caption as="h3" className={styles.sectionHeading}>
          {props.caption}
        </Caption>
        {props.captionDetail && <small className={styles.captionDetail}> · {props.captionDetail}</small>}
      </header>
      {props.children}
    </section>
  );
}

/** The buttons of a status card, one below the other and as wide as the card; the first is the main button. */
export function StatusCardActions(props: { children: ReactNode }) {
  return <div className={styles.actions}>{props.children}</div>;
}

/**
 * The last of the actions of a card about an export that failed, was held or was cancelled: closes the card without
 * exporting anything, and the room shows the last export of the session again. It says “Abbrechen” on a card that
 * failed or was held, and “Verstanden” on that of a cancelled export: there nothing is left to cancel, and nothing
 * opened that could be closed. It stands in the place of a cross at the card's corner (Zuri, 26.12.2026).
 */
export function DismissOutcomeButton(props: { isExportCancelled?: boolean; onDismiss: () => void }) {
  return (
    <Button onClick={props.onDismiss}>
      {props.isExportCancelled ? (
        <Trans comment="Room “Ausgabe”, last button of the card “Ausgabe abgebrochen.”: the person has read it; the card goes, nothing is exported. Not “Schließen” (= close), since nothing was opened">
          Verstanden
        </Trans>
      ) : (
        <Trans comment="Room “Ausgabe”, last button of the card of an export that failed or waits for a decision: closes the card, nothing is exported">
          Abbrechen
        </Trans>
      )}
    </Button>
  );
}

/** Below the buttons of a card: why none of them can start an export right now; nothing while they can. */
export function ExportBlockedNote(props: { exportBlockedReason: string | undefined }) {
  return props.exportBlockedReason ? <StatusCardNote>{props.exportBlockedReason}</StatusCardNote> : null;
}

/** The small links below the status card (“Ordner zeigen”, “Prüfsummen einer Ausgabe prüfen…”), side by side. */
export function StatusLinks(props: { children: ReactNode }) {
  return <div className={styles.links}>{props.children}</div>;
}
