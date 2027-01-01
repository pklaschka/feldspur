/**
 * The table of the sheet “Seitenzählung von …” (`PageNumberingSheet`): one row per scan page of the scan.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { Checkbox, TextInput } from "../../../../../ui/index.ts";
import {
  getCountedRows,
  getRowsWithScanSpread,
  getRowsWithTypedLabel,
  type PageNumberingRow,
} from "../../../model/index.ts";
import { PageNumberingTableHead } from "./PageNumberingTableHead.tsx";
import styles from "./PageNumberingTable.module.css";

/** Properties of `PageNumberingTable`. */
export interface PageNumberingTableProps {
  /** The scan pages as they are being entered, in page order. */
  pageNumberingRows: readonly PageNumberingRow[];
  /** Something was typed or ticked: the rows with that change. */
  onPageNumberingRowsChange: (pageNumberingRows: PageNumberingRow[]) => void;
}

/**
 * A table with one row per scan page of a diary scan: its number in the scan, the field “Seite im Tagebuch” (empty =
 * counted on from the page before; the placeholder shows what it counts to) and the box “Doppelseite” (a range typed in
 * the field ticks it by itself).
 */
export function PageNumberingTable({ pageNumberingRows, onPageNumberingRowsChange }: PageNumberingTableProps) {
  const { t } = useLingui();
  const countedRows = getCountedRows(pageNumberingRows);
  return (
    <table className={styles.pageNumberingTable}>
      <PageNumberingTableHead />
      <tbody>
        {pageNumberingRows.map((row, rowIndex) => {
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
                    onPageNumberingRowsChange(
                      getRowsWithTypedLabel(pageNumberingRows, row.scanPageIndex, event.currentTarget.value),
                    )
                  }
                />
              </td>
              <td>
                <Checkbox
                  checked={countedRow.isScanSpread}
                  onChange={(isScanSpread) =>
                    onPageNumberingRowsChange(getRowsWithScanSpread(pageNumberingRows, row.scanPageIndex, isScanSpread))
                  }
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
  );
}
