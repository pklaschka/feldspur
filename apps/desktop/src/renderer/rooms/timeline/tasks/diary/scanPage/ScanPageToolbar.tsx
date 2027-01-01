/**
 * The bar above the scan page in the task “Tagebuch”: paging, which page this is, the page numbering, the halves of a
 * double page, the magnifier and turning the scan (design `zeitachse-tagebuch`).
 */
import { Trans } from "@lingui/react/macro";
import { CommandIconButton, LinkButton } from "../../../../../ui/index.ts";
import { TIMELINE_COMMANDS } from "../../../commands.ts";
import { ScanPageMagnifierButton } from "./ScanPageMagnifierButton.tsx";
import type { ScanSpreadSide } from "./scanSpreadSides.ts";
import { ScanSpreadSideSwitch } from "./ScanSpreadSideSwitch.tsx";
import type { DiaryPlace } from "../../../model/index.ts";
import styles from "./ScanPageToolbar.module.css";

/** Properties of `ScanPageToolbar`. */
export interface ScanPageToolbarProps {
  /** The scan page shown. */
  place: Extract<DiaryPlace, { kind: "scanPage" }>;
  shownSide: ScanSpreadSide;
  onShownSideChange: (shownSide: ScanSpreadSide) => void;
  /**
   * Opens the sheet “Seitenzählung von …” for the scan shown, below the link it is given. While nothing is given, the
   * link rests (`aria-disabled`).
   */
  onOpenPageNumbering?: (link: HTMLElement) => void;
  /** Whether the magnifier is on; the button “Lupe” (command `toggleScanPageMagnifier`) shows it as pressed. */
  isMagnifierOn: boolean;
}

/**
 * The bar above a scan page: ‹ and › page through the scan pages of the session (commands `showPreviousScanPage`,
 * `showNextScanPage`), between them “Scanseite 1 von 5 · S. 2–3” (the page's number in its scan and its label in the
 * notebook), then “Seitenzählung…”. At the end the switch “Beide Seiten | Links | Rechts” (only for a double page,
 * `ScanSpreadSideSwitch`), “Lupe” (`ScanPageMagnifierButton`, key L) and “Scan um 90° drehen” (command
 * `rotateScanPage`). What the commands do is attached by `ScanPageWorkspace`.
 */
export function ScanPageToolbar(props: ScanPageToolbarProps) {
  const { place, onOpenPageNumbering } = props;
  const { numberInScan, scanPageCount } = place;
  const diaryPageLabel = place.scanPage.diaryPageLabel;
  return (
    <div className={styles.scanPageToolbar}>
      <CommandIconButton
        command={TIMELINE_COMMANDS.showPreviousScanPage}
        icon="chevron"
        variant="default"
        size="sm"
        className={styles.previous}
      />
      <b className={styles.position}>
        {diaryPageLabel === null ? (
          <Trans comment="Above a diary scan: which scan page (image or PDF page) of the scan is shown; the page has no label in the notebook yet">
            Scanseite {numberInScan} von {scanPageCount}
          </Trans>
        ) : (
          <Trans comment="Above a diary scan: which scan page (image or PDF page) of the scan is shown, and after the dot how the page is called in the notebook (“S.” = “Seite”, e.g. “S. 2–3”)">
            Scanseite {numberInScan} von {scanPageCount} · S. {diaryPageLabel}
          </Trans>
        )}
      </b>
      <CommandIconButton
        command={TIMELINE_COMMANDS.showNextScanPage}
        icon="chevron"
        variant="default"
        size="sm"
        className={styles.next}
      />
      <LinkButton
        className={styles.pageNumberingLink}
        aria-haspopup="dialog"
        aria-disabled={onOpenPageNumbering ? undefined : true}
        onClick={(event) => onOpenPageNumbering?.(event.currentTarget)}
      >
        <Trans comment="Link above a diary scan: opens the sheet in which the pages of the scan get the page numbers of the notebook">
          Seitenzählung…
        </Trans>
      </LinkButton>
      <span className={styles.end}>
        {place.scanPage.isScanSpread && (
          <ScanSpreadSideSwitch shownSide={props.shownSide} onShownSideChange={props.onShownSideChange} />
        )}
        <ScanPageMagnifierButton isMagnifierOn={props.isMagnifierOn} />
        <CommandIconButton command={TIMELINE_COMMANDS.rotateScanPage} icon="rotate" variant="default" size="sm" />
      </span>
    </div>
  );
}
