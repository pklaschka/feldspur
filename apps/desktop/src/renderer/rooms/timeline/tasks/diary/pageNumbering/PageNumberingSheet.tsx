/**
 * The sheet “Seitenzählung von …” below its link above the scan in the task “Tagebuch” (design `seitenzaehlung`): how
 * the pages of one diary scan are called in the notebook.
 */
import { Trans } from "@lingui/react/macro";
import { useId, useState } from "react";
import type { ScanPageView, SourceView } from "../../../../../../shared/api/index.ts";
import type { SessionChange } from "../../../useSessionChangeMutation.ts";
import {
  canCountFromFirst,
  getCountedRows,
  getInitialRows,
  getRowsCountingFromFirst,
  toScanPageLabelInputs,
} from "../../../model/index.ts";
import { PageNumberingSheetFooter } from "./PageNumberingSheetFooter.tsx";
import { PageNumberingTable } from "./PageNumberingTable.tsx";
import { usePageNumberingSheetPopover } from "./usePageNumberingSheetPopover.ts";
import styles from "./PageNumberingSheet.module.css";

/** Properties of `PageNumberingSheet`. */
export interface PageNumberingSheetProps {
  /** The diary scan whose pages are numbered. */
  scan: SourceView;
  /** Its scan pages, in page order. */
  scanPages: readonly ScanPageView[];
  /** The link “Seitenzählung…” that opened the sheet: the sheet hangs below it and gives it the focus back. */
  link: HTMLElement;
  /** Whether more diary scans of the same device follow, which “In den folgenden Scans weiterzählen” counts on into. */
  hasFollowingScans: boolean;
  /** Makes a change to the session; the sheet is closed by then. */
  onChange: (change: SessionChange) => void;
  /** The sheet was closed: by “Abbrechen”, “Übernehmen”, Esc or a click elsewhere. Unmount it then. */
  onClose: () => void;
}

/**
 * The sheet “Seitenzählung von Heft_Markt.pdf”: a table with one row per scan page of the scan, the field “Seite im
 * Tagebuch” (empty = counted on from the page before; the placeholder shows what it counts to) and the box
 * “Doppelseite” (a range typed in the field ticks it by itself). Below it “Fortlaufend ab S. 2 zählen” (empties every
 * label but the first), “In den folgenden Scans weiterzählen” (where more scans of the device follow), “Abbrechen” and
 * “Übernehmen” (one step in the history). A popover, not a modal dialog: it opens below its link as soon as it is
 * mounted, Esc or a click elsewhere drops what was typed. Mount it only while it is to be open.
 */
export function PageNumberingSheet(props: PageNumberingSheetProps) {
  const { scan, onClose } = props;
  const headingId = useId();
  const { sheetRef, close, closeOnToggle } = usePageNumberingSheetPopover(props.link, onClose);
  const [rows, setRows] = useState(() => getInitialRows(props.scanPages));
  const changeAndClose = (change: SessionChange) => {
    close();
    props.onChange(change);
  };
  const scanPageLabelInputs = toScanPageLabelInputs(rows);
  // “Fortlaufend ab S. 2 zählen” names the first page of the notebook, also when the first scan page is “2–3”.
  const firstDiaryPageLabel = getCountedRows(rows)[0]?.diaryPageLabel?.split(/\s*[-–—]\s*/)[0] ?? null;
  const fileName = scan.fileName;
  return (
    <dialog
      ref={sheetRef}
      popover="auto"
      className={styles.pageNumberingSheet}
      aria-labelledby={headingId}
      onToggle={closeOnToggle}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          changeAndClose((platform) => platform.setScanPageNumbering(scan.id, scanPageLabelInputs));
        }}
      >
        <h2 id={headingId} className={styles.heading}>
          <Trans comment="Heading of the sheet in which the pages of a diary scan get the page numbers of the notebook; {fileName}: the scan's file, such as Heft_Markt.pdf">
            Seitenzählung von {fileName}
          </Trans>
        </h2>
        <p className={styles.description}>
          <Trans>
            So heißen die Seiten in Zitaten und im Einsatztranskript. Feldspur zählt weiter, bis du etwas anderes
            einträgst.
          </Trans>
        </p>
        <PageNumberingTable pageNumberingRows={rows} onPageNumberingRowsChange={setRows} />
        <PageNumberingSheetFooter
          firstDiaryPageLabel={firstDiaryPageLabel}
          onCountFromFirst={canCountFromFirst(rows) ? () => setRows(getRowsCountingFromFirst(rows)) : undefined}
          onContinueIntoFollowingScans={
            props.hasFollowingScans
              ? () =>
                  changeAndClose(async (platform) => {
                    await platform.setScanPageNumbering(scan.id, scanPageLabelInputs);
                    return platform.continueScanPageNumbering(scan.id);
                  })
              : undefined
          }
          onCancel={close}
        />
      </form>
    </dialog>
  );
}
