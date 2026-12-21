/**
 * The sheet “Seitenzählung von …” below its link above the scan in the task “Tagebuch” (design `seitenzaehlung`): how
 * the pages of one diary scan are called in the notebook.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useEffect, useId, useRef, useState } from "react";
import type { ScanPageView, SourceView } from "../../../../shared/api.ts";
import { Button, Checkbox, TextInput } from "../../../ui/index.ts";
import type { SessionChange } from "../useSessionChangeMutation.ts";
import {
  canCountFromFirst,
  getCountedRows,
  getInitialRows,
  getRowsCountingFromFirst,
  getRowsWithScanSpread,
  getRowsWithTypedLabel,
  toScanPageLabelInputs,
} from "./pageNumbering.ts";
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
// long-function: one table and its row of buttons in the order of the design
export function PageNumberingSheet(props: PageNumberingSheetProps) {
  const { t } = useLingui();
  const { scan, link, onClose } = props;
  const sheet = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  const [rows, setRows] = useState(() => getInitialRows(props.scanPages));
  const countedRows = getCountedRows(rows);
  // Syncs the popover's open state with the sheet being shown: opening is a step outside React; `source` hangs the
  // sheet at the link and gives the focus back to it on closing.
  useEffect(() => {
    const element = sheet.current!;
    element.showPopover({ source: link });
    element.querySelector("input")?.focus();
    // Closing a closed popover would throw; `togglePopover(false)` does nothing then. When the sheet leaves the
    // page, React has taken the element out before this runs: the browser closed it with that, and a call on an
    // element outside the page throws.
    return () => {
      if (element.isConnected) element.togglePopover(false);
    };
  }, [link]);
  // Whether the sheet itself closed (“Abbrechen”, “Übernehmen”, “In den folgenden Scans weiterzählen”) and already
  // said so: the `toggle` that follows then reports nothing a second time; Esc and a click elsewhere report through it.
  const isClosedBySheetRef = useRef(false);
  const close = () => {
    isClosedBySheetRef.current = true;
    sheet.current?.togglePopover(false);
    onClose();
  };
  const changeAndClose = (change: SessionChange) => {
    close();
    props.onChange(change);
  };
  const scanPageLabelInputs = toScanPageLabelInputs(rows);
  // “Fortlaufend ab S. 2 zählen” names the first page of the notebook, also when the first scan page is “2–3”.
  const firstDiaryPageLabel = countedRows[0]?.diaryPageLabel?.split(/\s*[-–—]\s*/)[0] ?? null;
  const fileName = scan.fileName;
  return (
    <dialog
      ref={sheet}
      popover="auto"
      className={styles.pageNumberingSheet}
      aria-labelledby={headingId}
      onToggle={(event) => {
        if (event.newState === "closed" && !isClosedBySheetRef.current) onClose();
      }}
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
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">
                <Trans comment="Column heading in the sheet “Seitenzählung”: the number of the image or PDF page in the scan file">
                  Scanseite
                </Trans>
              </th>
              <th scope="col">
                <Trans comment="Column heading in the sheet “Seitenzählung”: how the page is called in the notebook, such as 4, 6–7 or A1">
                  Seite im Tagebuch
                </Trans>
              </th>
              <th scope="col">
                <span data-visually-hidden>
                  <Trans comment="Column heading in the sheet “Seitenzählung”, read out only: the column holds the box “Doppelseite”">
                    Doppelseite
                  </Trans>
                </span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => {
              const scanPageNumber = rowIndex + 1;
              const countedRow = countedRows[rowIndex]!;
              return (
                <tr key={row.scanPageIndex}>
                  <th scope="row" className={styles.scanPageNumber}>
                    {scanPageNumber}
                  </th>
                  <td>
                    <TextInput
                      className={styles.diaryPageLabelInput}
                      value={row.typedDiaryPageLabel}
                      placeholder={countedRow.diaryPageLabel ?? ""}
                      aria-label={t({
                        comment:
                          "Name of a field in the sheet “Seitenzählung”: how the scan page is called in the notebook; empty counts on from the page before",
                        message: `Seite im Tagebuch für Scanseite ${scanPageNumber}`,
                      })}
                      onChange={(event) =>
                        setRows(getRowsWithTypedLabel(rows, row.scanPageIndex, event.currentTarget.value))
                      }
                    />
                  </td>
                  <td>
                    <Checkbox
                      checked={countedRow.isScanSpread}
                      onChange={(isScanSpread) => setRows(getRowsWithScanSpread(rows, row.scanPageIndex, isScanSpread))}
                    >
                      <Trans comment="Box in a row of the sheet “Seitenzählung”: the scan page shows two pages of the notebook side by side">
                        Doppelseite
                      </Trans>
                    </Checkbox>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <footer className={styles.footer}>
          {canCountFromFirst(rows) && (
            <Button size="sm" onClick={() => setRows(getRowsCountingFromFirst(rows))}>
              <Trans comment="Button in the sheet “Seitenzählung”: empties every label but the first, so all pages count on from it; {firstDiaryPageLabel}: the first page's label, such as 2">
                Fortlaufend ab S. {firstDiaryPageLabel} zählen
              </Trans>
            </Button>
          )}
          {props.hasFollowingScans && (
            <Button
              size="sm"
              onClick={() =>
                changeAndClose(async (platform) => {
                  await platform.setScanPageNumbering(scan.id, scanPageLabelInputs);
                  return platform.continueScanPageNumbering(scan.id);
                })
              }
            >
              <Trans comment="Button in the sheet “Seitenzählung”: takes the numbering over and counts on into the following diary scans of the same device">
                In den folgenden Scans weiterzählen
              </Trans>
            </Button>
          )}
          <span className={styles.end}>
            <Button size="sm" onClick={close}>
              <Trans comment="Button in the sheet “Seitenzählung”: closes it without changing anything">
                Abbrechen
              </Trans>
            </Button>
            <Button size="sm" variant="primary" type="submit">
              <Trans comment="Button in the sheet “Seitenzählung”: saves the page labels and closes the sheet">
                Übernehmen
              </Trans>
            </Button>
          </span>
        </footer>
      </form>
    </dialog>
  );
}
