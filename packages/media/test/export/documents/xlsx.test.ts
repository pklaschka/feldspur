/**
 * Excel file without third-party library (`packages/media/src/export/documents/xlsx.ts`) and the document variables for MAXQDA
 * (`getDocumentVariables` in `packages/media/src/export/export.ts`).
 */
import { inflateRawSync } from "node:zlib";
import { describe, expect, it } from "vite-plus/test";
import { getDocumentVariables } from "../../../src/export/documents/document-variables.ts";
import { getColumnName, createXlsx } from "../../../src/export/documents/xlsx.ts";
import type { SessionTranscript } from "../../../src/session-transcript/session-transcript-model.shared.ts";

describe("Excel file", () => {
  it.each`
    number | column
    ${0}   | ${"A"}
    ${1}   | ${"B"}
    ${25}  | ${"Z"}
    ${26}  | ${"AA"}
    ${27}  | ${"AB"}
    ${701} | ${"ZZ"}
    ${702} | ${"AAA"}
  `("column $number is called $column as in Excel", ({ number, column }) => {
    expect(getColumnName(number)).toBe(column);
  });

  it("writes text and numbers into a valid archive", () => {
    // When: a table with special characters, a number and an empty row is written
    const buffer = createXlsx([
      ["Name", "Zahl"],
      ["Ä & <b>", 1.5],
      [null, ""],
    ]);
    // Then: a valid archive with escaped text, number and empty row
    const files = unzip(buffer);
    expect(Object.keys(files)).toContain("[Content_Types].xml");
    const sheet = files["xl/worksheets/sheet1.xml"]!;
    expect(sheet).toContain('<c r="A2" t="inlineStr"><is><t xml:space="preserve">Ä &amp; &lt;b&gt;</t></is></c>');
    expect(sheet).toContain('<c r="B2"><v>1.5</v></c>');
    expect(sheet).toContain('<row r="3"></row>');
  });

  it("carries custom properties as Office expects them", () => {
    const files = unzip(createXlsx([["Name"]], "Tabelle1", [{ name: "Feld & Spur", value: "<1>" }]));
    expect(files["docProps/custom.xml"]).toContain('pid="2" name="Feld &amp; Spur"><vt:lpwstr>&lt;1&gt;</vt:lpwstr>');
    expect(files["[Content_Types].xml"]).toContain('PartName="/docProps/custom.xml"');
    expect(files["_rels/.rels"]).toContain('Target="docProps/custom.xml"');
  });

  it("the same content yields the same file byte for byte", () => {
    expect(createXlsx([["Name"]]).equals(createXlsx([["Name"]]))).toBe(true);
  });
});

describe("Document variables for MAXQDA", () => {
  const sessionTranscript = {
    header: {
      title: "Testmarkt",
      date: "2026-09-14",
      place: "Marktplatz",
      researchers: ["A. Muster"],
      reference: "ZOOM",
      sources: ["A-01", "V-01"],
      extra: { DOI: "10.1234/abc", Ort: "doppelt", " ": "leer" },
      montageId: "FS-ABCD-EFGH-JKLM",
      montageVideoId: "FS-ABCD-EFGH",
      montageModeLabel: "Echtzeit",
    },
    plan: {
      durationMs: 90_000,
      segments: [{ startPlainDateTimeMs: 10 * 3_600_000, endPlainDateTimeMs: 10 * 3_600_000 + 90_000 }],
    },
    timelineInput: {
      session: { timeZone: "Europe/Berlin" },
      sources: [{ id: "s1", deviceId: "d1" }],
      devices: [
        { id: "d1", label: "ZOOM" },
        { id: "d2", label: "ungenutzt" },
      ],
    },
    resolvedTimeline: { placements: new Map([["s1", {}]]) },
  } as unknown as SessionTranscript;

  it("starts with document group and document name, then one column per variable", () => {
    // When: the variables for the document “2026-09-14_Testmarkt” are formed
    const [head, row] = getDocumentVariables(sessionTranscript, "2026-09-14_Testmarkt");
    // Then: first group and name, then the details; a duplicate name gets “(Einsatz)”, an empty one is dropped
    expect(head!.slice(0, 2)).toEqual(["Dokumentgruppe", "Dokumentname"]);
    expect(row!.slice(0, 2)).toEqual(["", "2026-09-14_Testmarkt"]);
    const rowObject = Object.fromEntries(head!.map((columnName, index) => [columnName, row![index]]));
    expect(rowObject).toMatchObject({
      Einsatz: "Testmarkt",
      Datum: "2026-09-14",
      Ort: "Marktplatz",
      Geräte: "ZOOM",
      Quellen: 2,
      Beginn: "10:00:00",
      Ende: "10:01:30",
      "Videolänge (Min.)": 1.5,
      DOI: "10.1234/abc",
      "Ort (Einsatz)": "doppelt",
      // the whole montage ID with all three blocks, not only the two from the video
      "Montage-ID": "FS-ABCD-EFGH-JKLM",
    });
    expect(head).not.toContain(" ");
  });
});

/** Read ZIP (only what createXlsx() writes): name → text. */
export function unzip(buffer: Buffer): Record<string, string> {
  const out: Record<string, string> = {};
  let offset = 0;
  while (buffer.readUInt32LE(offset) === 0x04034b50) {
    const size = buffer.readUInt32LE(offset + 18);
    const nameLen = buffer.readUInt16LE(offset + 26);
    const extra = buffer.readUInt16LE(offset + 28);
    const name = buffer.subarray(offset + 30, offset + 30 + nameLen).toString("utf8");
    const start = offset + 30 + nameLen + extra;
    out[name] = inflateRawSync(buffer.subarray(start, start + size)).toString("utf8");
    offset = start + size;
  }
  return out;
}
