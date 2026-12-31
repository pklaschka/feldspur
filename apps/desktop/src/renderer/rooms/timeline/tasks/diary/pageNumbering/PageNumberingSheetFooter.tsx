/**
 * The row of buttons at the bottom of the sheet “Seitenzählung von …” (`PageNumberingSheet`).
 */
import { Trans } from "@lingui/react/macro";
import { Button } from "../../../../../ui/index.ts";
import styles from "./PageNumberingSheetFooter.module.css";

/** Properties of `PageNumberingSheetFooter`. */
export interface PageNumberingSheetFooterProps {
  /** The label of the first page, which “Fortlaufend ab S. 2 zählen” names; `null` while it has none. */
  firstDiaryPageLabel: string | null;
  /** “Fortlaufend ab S. 2 zählen”; not given while there is nothing to empty (`canCountFromFirst`). */
  onCountFromFirst?: () => void;
  /** “In den folgenden Scans weiterzählen”; not given where no scan of the device follows. */
  onContinueIntoFollowingScans?: () => void;
  /** “Abbrechen”: closes the sheet without changing anything. */
  onCancel: () => void;
}

/**
 * The `<footer>` of the sheet “Seitenzählung”: at the left “Fortlaufend ab S. 2 zählen” (empties every label but the
 * first) and “In den folgenden Scans weiterzählen”, each only where it is given; at the right “Abbrechen” and
 * “Übernehmen”, which submits the form around it.
 */
export function PageNumberingSheetFooter(props: PageNumberingSheetFooterProps) {
  const { firstDiaryPageLabel } = props;
  return (
    <footer className={styles.pageNumberingSheetFooter}>
      {props.onCountFromFirst && (
        <Button size="sm" onClick={props.onCountFromFirst}>
          <Trans comment="Button in the sheet “Seitenzählung”: empties every label but the first, so all pages count on from it; {firstDiaryPageLabel}: the first page's label, such as 2">
            Fortlaufend ab S. {firstDiaryPageLabel} zählen
          </Trans>
        </Button>
      )}
      {props.onContinueIntoFollowingScans && (
        <Button size="sm" onClick={props.onContinueIntoFollowingScans}>
          <Trans comment="Button in the sheet “Seitenzählung”: takes the numbering over and counts on into the following diary scans of the same device">
            In den folgenden Scans weiterzählen
          </Trans>
        </Button>
      )}
      <span className={styles.end}>
        <Button size="sm" onClick={props.onCancel}>
          <Trans comment="Button in the sheet “Seitenzählung”: closes it without changing anything">Abbrechen</Trans>
        </Button>
        <Button size="sm" variant="primary" type="submit">
          <Trans comment="Button in the sheet “Seitenzählung”: saves the page labels and closes the sheet">
            Übernehmen
          </Trans>
        </Button>
      </span>
    </footer>
  );
}
