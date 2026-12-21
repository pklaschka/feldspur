/**
 * The column headings of the table in the sheet “Seitenzählung von …” (`PageNumberingTable`).
 */
import { Trans } from "@lingui/react/macro";

/**
 * The `<thead>` of the table “Seitenzählung”: “Scanseite”, “Seite im Tagebuch”, and a heading read out only for the
 * column of the box “Doppelseite”. Its look comes from the table around it.
 */
export function PageNumberingTableHead() {
  return (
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
  );
}
