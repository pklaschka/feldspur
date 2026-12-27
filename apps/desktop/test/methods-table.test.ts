/**
 * Overview key figures and table for the methods section (`apps/desktop/src/shared/methods-table.ts`): rows for input
 * and output across several sessions and the versions for copying.
 */
import type { MethodsMaterialRow, MethodsSessionSummary } from "@feldspur/media";
import { describe, expect, it } from "vite-plus/test";
import {
  formatBasisText,
  combineMaterial,
  formatHms,
  getMaterialTable,
  formatMethodsHtml,
  formatMethodsMarkdown,
  formatMethodsPlainText,
  getOutputTable,
  formatSoftwareLine,
} from "../src/shared/methods-table.ts";

describe("Duration", () => {
  it.each`
    ms            | text
    ${0}          | ${"0:00:00"}
    ${250_000}    | ${"0:04:10"}
    ${6_480_000}  | ${"1:48:00"}
    ${90_061_000} | ${"25:01:01"}
  `("$ms ms reads as $text (always h:mm:ss)", ({ ms, text }) => {
    expect(formatHms(ms)).toBe(text);
  });
});

describe("Cell “Zeitbeleg” (time evidence)", () => {
  it.each`
    scenario                         | line                                                             | text
    ${"one piece of evidence"}       | ${{ basis: { metadata: 98 } }}                                   | ${"Metadaten"}
    ${"several pieces of evidence"}  | ${{ basis: { filename: 14, metadata: 98 } }}                     | ${"Metadaten (98), Dateiname (14)"}
    ${"one clock correction"}        | ${{ basis: { metadata: 3 }, correctionsMs: [42_000] }}           | ${"Metadaten; Uhr um +0:42 korrigiert"}
    ${"several clock corrections"}   | ${{ basis: { metadata: 3 }, correctionsMs: [70_000, -167_000] }} | ${"Metadaten; Uhr korrigiert (−2:47 bis +1:10)"}
    ${"sources without time of day"} | ${{ basis: { metadata: 4, none: 1 } }}                           | ${"Metadaten (4), ohne Uhrzeit (1)"}
    ${"context"}                     | ${{ basis: { context: 2 } }}                                     | ${"Kontext, ohne Uhrzeit"}
    ${"diary with entries only"}     | ${{ sourceKind: "diary", files: 0, diaryEntries: 3 }}            | ${"notierte Uhrzeit"}
  `("$scenario: $text", ({ line, text }) => {
    expect(formatBasisText(createRow(line))).toBe(text);
  });
});

describe("input across several sessions", () => {
  it("combines the same kind and the same device into one row", () => {
    const sum = combineMaterial([createSession(1), createSession(2)]);
    expect(sum.map((row) => [row.sourceKind, row.device, row.files])).toEqual([
      ["video", "Kamera", 20],
      ["audio", "Rekorder", 4],
      ["photo", "Handy", 10],
      ["diary", "", 4],
    ]);
    expect(sum[0]).toMatchObject({ durationMs: 7_200_000, basis: { metadata: 20 }, correctionsMs: [42_000] });
    expect(sum[3]!.diaryEntries).toBe(14);
  });

  it("keeps different devices of the same kind apart", () => {
    const second = createSession(2, { material: [createRow({ device: "Handy", files: 3, basis: { filename: 3 } })] });
    expect(combineMaterial([createSession(1), second]).map((row) => `${row.sourceKind} ${row.device}`)).toEqual([
      "video Handy",
      "video Kamera",
      "audio Rekorder",
      "photo Handy",
      "diary ",
    ]);
  });

  it("gives one row per kind across several sessions, without a device column", () => {
    expect(getMaterialTable([createSession(1), createSession(2)])).toEqual({
      caption: "Eingang: Aufzeichnungen aus 2 Einsätzen (14.09.2026 bis 15.09.2026)",
      head: ["Eingang", "Anzahl", "Dauer (h:mm:ss)", "Zeitbeleg"],
      rows: [
        ["Video", "20", "2:00:00", "Metadaten; Uhr um +0:42 korrigiert"],
        ["Ton", "4", "3:00:00", "angesagte Uhrzeit (2), Folgeaufnahme (2)"],
        ["Fotos", "10", "–", "Metadaten (8), ohne Uhrzeit (2)"],
        ["Tagebuch", "14 Einträge, 4 Dateien", "–", "notierte Uhrzeit"],
      ],
      footnotes: [],
    });
  });

  it("names only its day and the devices by name for a single session", () => {
    const materialTable = getMaterialTable([createSession(1)]);
    expect(materialTable.caption).toBe("Eingang: Aufzeichnungen aus einem Einsatz (14.09.2026)");
    expect(materialTable.head[1]).toBe("Gerät");
    expect(materialTable.rows.map((row) => row[1])).toEqual(["Kamera", "Rekorder", "Handy", "–"]);
  });

  it("combines differently named devices of the same kind across several days", () => {
    // Given: the same phone has a different name on the second day
    const second = createSession(2, {
      material: [createRow({ device: "Google Pixel 9A Video", files: 3, basis: { filename: 3 } })],
    });
    const first = createSession(1, {
      material: [createRow({ device: "Google Pixel 9a", files: 2, basis: { filename: 2 } })],
    });
    // Then: one video row with 5 files
    expect(getMaterialTable([first, second]).rows).toEqual([["Video", "5", expect.any(String), "Dateiname"]]);
  });
});

describe("who was in the field (= „Forschende im Feld“), below the input", () => {
  const TA = { name: "Testperson A", short: "TA" };
  const TB = { name: "Testperson B", short: "TB" };

  it.each`
    scenario                                  | sessions                                                                                                                             | footnotes
    ${"nobody entered"}                       | ${[createSession(1)]}                                                                                                                | ${[]}
    ${"nobody entered in any of several"}     | ${[createSession(1), createSession(2)]}                                                                                              | ${[]}
    ${"no session chosen"}                    | ${[]}                                                                                                                                | ${[]}
    ${"one session"}                          | ${[createSession(1, { presentPersons: [TA, TB] })]}                                                                                  | ${["Forschende im Feld: Testperson A (TA), Testperson B (TB)"]}
    ${"several, by date"}                     | ${[createSession(2, { presentPersons: [TA] }), createSession(1, { presentPersons: [TA, TB] })]}                                      | ${["Forschende im Feld: 14.09.: TA, TB; 15.09.: TA"]}
    ${"several, one without an entry"}        | ${[createSession(1), createSession(2, { presentPersons: [TB] })]}                                                                    | ${["Forschende im Feld: 15.09.: TB"]}
    ${"two on one day"}                       | ${[createSession(1, { presentPersons: [TA] }), createSession(2, { date: "2026-09-14", presentPersons: [TB] })]}                      | ${["Forschende im Feld: 14.09.2026 Testmarkt 1: TA; 14.09.2026 Testmarkt 2: TB"]}
    ${"over the turn of the year"}            | ${[createSession(1, { presentPersons: [TA] }), createSession(2, { date: "2027-01-02", presentPersons: [TB] })]}                      | ${["Forschende im Feld: 14.09.2026: TA; 02.01.2027: TB"]}
    ${"two people with the same short label"} | ${[createSession(1, { presentPersons: [TA, TB] }), createSession(2, { presentPersons: [{ name: "Toni Ahorn", short: "TA" }, TB] })]} | ${["Forschende im Feld: 14.09.: Testperson A, TB; 15.09.: Toni Ahorn, TB"]}
  `("$scenario: $footnotes", ({ sessions, footnotes }) => {
    expect(getMaterialTable(sessions).footnotes).toEqual(footnotes);
  });
});

describe("a session whose date is not known yet", () => {
  const awaitingSession = createSession(1, { isDateAwaitingMaterial: true });

  it("is counted in the caption without a day", () => {
    expect(getMaterialTable([awaitingSession]).caption).toBe("Eingang: Aufzeichnungen aus einem Einsatz");
    expect(getMaterialTable([awaitingSession, createSession(2)]).caption).toBe(
      "Eingang: Aufzeichnungen aus 2 Einsätzen (15.09.2026)",
    );
  });

  it("is left out of the output, because it cannot be exported", () => {
    expect(getOutputTable([awaitingSession]).rows).toEqual([]);
  });
});

describe("output per session", () => {
  it("lists session transcript and montage video; the full montage ID is given with the session transcript", () => {
    expect(getOutputTable([createSession(2), createSession(1)]).rows).toEqual([
      ["14.09.2026 Testmarkt 1", "Einsatztranskript", ".docx", "100 Zeilen", "FS-AAA1-BBB1-CCC1"],
      ["", "Montagevideo", ".mp4", "1:30:00, Echtzeit", ""],
      ["15.09.2026 Testmarkt 2", "Einsatztranskript", ".docx", "200 Zeilen", "FS-AAA2-BBB2-CCC2"],
      ["", "Montagevideo", ".mp4", "1:30:00, Echtzeit", ""],
    ]);
  });

  it.each`
    montage       | scope
    ${"Echtzeit"} | ${"Länge unklar, 2 Quellen weit weg vom Datum, Echtzeit"}
    ${"Episoden"} | ${"1:30:00, Episoden"}
  `("names for sources far from the date in $montage: $scope (#226)", ({ montage: montageModeLabel, scope }) => {
    // Given: two sources lie far from the session's date
    const summary = createSession(1);
    const far = {
      ...summary,
      expectedExportOutput: { ...summary.expectedExportOutput, farFromDate: 2, montageModeLabel },
    };
    // Then: in real time no length is given (the montage bridges the gap), by episodes it is
    expect(getOutputTable([far]).rows[1]).toEqual(["", "Montagevideo", ".mp4", scope, ""]);
  });

  it("omits the montage video when exporting without video, and names context items", () => {
    const summary = createSession(1);
    const without = {
      ...summary,
      expectedExportOutput: {
        ...summary.expectedExportOutput,
        video: false,
        context: 3,
        sessionTranscriptLineCount: 1,
      },
    };
    expect(getOutputTable([without]).rows).toEqual([
      ["14.09.2026 Testmarkt 1", "Einsatztranskript", ".docx", "1 Zeile, 3 Kontextstücke", "FS-AAA1-BBB1-CCC1"],
    ]);
  });

  it("skips sessions from which nothing can be exported", () => {
    const summary = createSession(1);
    expect(
      getOutputTable([{ ...summary, expectedExportOutput: { ...summary.expectedExportOutput, durationMs: 0 } }]).rows,
    ).toEqual([]);
  });
});

describe("For copying", () => {
  const tables = [
    {
      caption: "Eingang",
      head: ["Eingang", "Gerät"],
      rows: [["Video", "Kamera A|B"]],
      footnotes: ["Forschende im Feld: Jo <Ost>"],
    },
    { caption: "Ausgabe", head: ["Einsatz"], rows: [["Markt <Ost> & West"]], footnotes: [] },
  ];
  const software = formatSoftwareLine({
    version: "0.4.0",
    releasePlainDateString: "2026-12-01",
    doi: "10.5281/zenodo.24289969",
  });

  it("names Feldspur with version and DOI below the tables", () => {
    expect(software).toContain("Zusammengeführt und ausgegeben mit Feldspur, Version 0.4.0: Klaschka, Z. N. (2026).");
    expect(software).toContain("https://doi.org/10.5281/zenodo.24289969");
  });

  it("Markdown: heading, table with header row, vertical bars escaped", () => {
    expect(formatMethodsMarkdown(tables, software)).toBe(
      [
        "**Eingang**",
        "",
        "| Eingang | Gerät |",
        "| --- | --- |",
        "| Video | Kamera A\\|B |",
        "",
        "Forschende im Feld: Jo <Ost>",
        "",
        "**Ausgabe**",
        "",
        "| Einsatz |",
        "| --- |",
        "| Markt <Ost> & West |",
        "",
        software,
        "",
      ].join("\n"),
    );
  });

  it("HTML for Word: real tables, special characters escaped", () => {
    const html = formatMethodsHtml(tables, software);
    expect(html.match(/<table/g)).toHaveLength(2);
    expect(html).toContain("<p><b>Eingang</b></p>");
    expect(html).toContain("</table>\n<p>Forschende im Feld: Jo &lt;Ost&gt;</p>\n<p><b>Ausgabe</b></p>");
    expect(html).toContain(">Markt &lt;Ost&gt; &amp; West</td>");
    expect(html).not.toContain("<Ost>");
  });

  it("Text: columns separated by tabs", () => {
    expect(formatMethodsPlainText(tables, software)).toBe(
      `Eingang\nEingang\tGerät\nVideo\tKamera A|B\nForschende im Feld: Jo <Ost>\n\nAusgabe\nEinsatz\nMarkt <Ost> & West\n\n${software}\n`,
    );
  });
});

/** Made-up session; `dayNumber` distinguishes day, title and montage ID. */
function createSession(dayNumber: number, patch: Partial<MethodsSessionSummary> = {}): MethodsSessionSummary {
  return {
    sessionId: `s${dayNumber}`,
    title: `Testmarkt ${dayNumber}`,
    date: `2026-09-1${3 + dayNumber}`,
    isDateAwaitingMaterial: false,
    sources: 19,
    unsynced: 0,
    presentPersons: [],
    material: [
      createRow({ files: 10, durationMs: 3_600_000, basis: { metadata: 10 }, correctionsMs: [42_000] }),
      createRow({
        sourceKind: "audio",
        device: "Rekorder",
        files: 2,
        durationMs: 5_400_000,
        basis: { spoken: 1, follows: 1 },
      }),
      createRow({ sourceKind: "photo", device: "Handy", files: 5, basis: { metadata: 4, none: 1 } }),
      createRow({ sourceKind: "diary", device: "", files: 2, diaryEntries: 7, basis: { diary: 2 } }),
    ],
    expectedExportOutput: {
      sessionTranscriptLineCount: 100 * dayNumber,
      context: 0,
      durationMs: 5_400_000,
      montageModeLabel: "Echtzeit",
      montageId: `FS-AAA${dayNumber}-BBB${dayNumber}-CCC${dayNumber}`,
      montageVideoId: `FS-AAA${dayNumber}-BBB${dayNumber}`,
      farFromDate: 0,
      video: true,
    },
    exported: "current",
    exportedAt: "2026-09-20T08:00:00.000Z",
    marks: [],
    ...patch,
  };
}

function createRow(patch: Partial<MethodsMaterialRow>): MethodsMaterialRow {
  return {
    sourceKind: "video",
    device: "Kamera",
    files: 1,
    durationMs: 0,
    basis: {},
    correctionsMs: [],
    ...patch,
  };
}
