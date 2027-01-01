/**
 * Smallest possible Excel file (.xlsx) with one worksheet, without an additional dependency.
 * Enough for tables that MAXQDA reads in (document variables). Text is directly in the cell (inlineStr),
 * numbers as numbers.
 *
 * Context: export of a session. `export-writers.ts` writes the file
 * `…_Variablen.xlsx` with it; the content is assembled there by `getDocumentVariables`.
 */
import type { DocumentProperty } from "../export-identity.ts";
import { escapeXml } from "../../xml.shared.ts";
import { createZip } from "../../zip.ts";

/** Content of a cell; null and "" leave the cell empty. */
export type Cell = string | number | null;

/**
 * Marks a property of an Office file as a custom one, whose name the file itself defines. Fixed by the file format:
 * every custom property of every Office file carries this same id (`FMTID_UserDefinedProperties`).
 */
const CUSTOM_PROPERTY_FORMAT_ID = "{D5CDD505-2E9C-101B-9397-08002B2CF9AE}";

/**
 * Table as .xlsx; the first row is the column headers.
 *
 * @param documentProperties Custom properties of the file, which the table does not show.
 */
export function createXlsx(
  rows: Cell[][],
  sheetName = "Tabelle1",
  documentProperties: readonly DocumentProperty[] = [],
): Buffer {
  const hasProperties = documentProperties.length > 0;
  const files: [string, string][] = [
    [
      "[Content_Types].xml",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>${hasProperties ? '<Override PartName="/docProps/custom.xml" ContentType="application/vnd.openxmlformats-officedocument.custom-properties+xml"/>' : ""}</Types>`,
    ],
    [
      "_rels/.rels",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>${hasProperties ? '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/custom-properties" Target="docProps/custom.xml"/>' : ""}</Relationships>`,
    ],
    [
      "xl/workbook.xml",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${escapeXml(sheetName.slice(0, 31))}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    ],
    [
      "xl/_rels/workbook.xml.rels",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
    ],
    ["xl/worksheets/sheet1.xml", formatSheetXml(rows)],
    ...(hasProperties
      ? [["docProps/custom.xml", formatCustomPropertiesXml(documentProperties)] satisfies [string, string]]
      : []),
  ];
  return createZip(files.map(([name, text]) => ({ name, content: Buffer.from(text, "utf8") })));
}

/** Column name as in Excel: 0 → A, 25 → Z, 26 → AA. */
export function getColumnName(columnIndex: number): string {
  let letters = "";
  for (let rest = columnIndex + 1; rest > 0; rest = Math.floor((rest - 1) / 26))
    letters = String.fromCharCode(65 + ((rest - 1) % 26)) + letters;
  return letters;
}

function formatSheetXml(rows: Cell[][]): string {
  const body = rows
    .map((row, rowIndex) => {
      const cells = row
        .map((cell, columnIndex) => {
          const ref = `${getColumnName(columnIndex)}${rowIndex + 1}`;
          if (cell === null || cell === "") return "";
          if (typeof cell === "number") return `<c r="${ref}"><v>${cell}</v></c>`;
          return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(cell)}</t></is></c>`;
        })
        .join("");
      return `<row r="${rowIndex + 1}">${cells}</row>`;
    })
    .join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${body}</sheetData></worksheet>`;
}

/** The part of an Office file with its custom properties. */
function formatCustomPropertiesXml(documentProperties: readonly DocumentProperty[]): string {
  // The file format reserves the numbers 0 and 1.
  const properties = documentProperties.map(
    ({ name, value }, index) =>
      `<property fmtid="${CUSTOM_PROPERTY_FORMAT_ID}" pid="${index + 2}" name="${escapeXml(name)}"><vt:lpwstr>${escapeXml(value)}</vt:lpwstr></property>`,
  );
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/custom-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">${properties.join("")}</Properties>`;
}
