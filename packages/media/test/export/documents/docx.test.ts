/**
 * Session transcript as .docx (`packages/media/src/export/documents/docx.ts`): an f4 transcript, its line breaks and the “Kontext”
 * (context) section. The file is unpacked and its XML checked; a hand-built session transcript serves as input.
 */
import { describe, expect, it } from "vite-plus/test";
import { createSessionTranscriptDocx } from "../../../src/export/documents/docx.ts";
import type { Still } from "../../../src/montage/stills.ts";
import {
  createEntry,
  createMockSessionTranscript,
  createLine,
  END,
  getDocumentXml,
  getParagraphTexts,
} from "./docx-text.ts";
import type {
  SessionTranscript,
  SessionTranscriptContext,
  SessionTranscriptEntry,
} from "../../../src/session-transcript/session-transcript-model.shared.ts";

describe("Session transcript .docx: an f4 transcript", () => {
  it("ends each line with the time mark at which the next one begins; the first behind the beginning of the montage", async () => {
    expect(
      await getChronology([
        createEntry({ kind: "start", head: "Ton A-01 beginnt", body: "ZOOM0001.m4a. Zeit: Metadaten" }),
        createLine(6000, "B1", "Guten Morgen."),
        createEntry({ montageMs: 22_500, kind: "photo", head: "Foto F-001", body: "IMG_1.jpg" }),
        END,
      ]),
    ).toEqual([
      "Chronologie",
      "Beginn: Beginn der Montage #00:00:00-0#",
      "Ton A-01 beginnt: ZOOM0001.m4a. Zeit: Metadaten (10:41:09 Uhr) #00:00:06-0#",
      "B1: Guten Morgen. (A-01, 10:41:09 Uhr) #00:00:22-5#",
      "Foto F-001: IMG_1.jpg (10:41:09 Uhr) #00:01:00-0#",
      "Ende: Ende der Montage",
    ]);
  });

  it("writes no parenthesis within the parenthesis and no person before the colon", async () => {
    const diaryEntry = createEntry({
      kind: "diary",
      plainTimeString: "10:42 (notiert, bezieht sich auf ca. 10:27–10:42)",
      head: "Tagebuch T-01 · S. 3 (Block: A5 (blau), Testperson A)",
      diaryDeviceAndPersonName: "Block: A5 (blau), Testperson A",
      body: "Kurzform: Es riecht nach Brot.",
    });
    expect((await getChronology([diaryEntry]))[2]).toBe(
      "Tagebuch T-01 · S. 3: Kurzform: Es riecht nach Brot. (Block: A5, blau, Testperson A, 10:42 Uhr, notiert, bezieht sich auf ca. 10:27–10:42 Uhr)",
    );
  });

  it.each`
    situation                                   | entry                                                  | text
    ${"a line without a speaker"}               | ${createLine(0, "", "Um 10:40: Regen.")}               | ${"Mitschrift: Um 10:40: Regen. (A-01, 10:41:09 Uhr)"}
    ${"a line without text"}                    | ${createLine(0, "B1", "")}                             | ${"B1: (A-01, 10:41:09 Uhr)"}
    ${"a line of the only transcription"}       | ${createLine(0, "B1", "Ja.", { head: "" })}            | ${"B1: Ja. (10:41:09 Uhr)"}
    ${"a speaker with a time of day"}           | ${createLine(0, "Gast 10:40", "Ja.")}                  | ${"Gast 10.40: Ja. (A-01, 10:41:09 Uhr)"}
    ${"an interval without text"}               | ${createEntry({ kind: "card", head: "Leerlauf" })}     | ${"Leerlauf: (10:41:09 Uhr)"}
    ${"a time of day in the text"}              | ${createLine(0, "B1", "Seit 06:15:30.")}               | ${"B1: Seit 06:15:30. (A-01, 10:41:09 Uhr)"}
    ${"a hash sign in the text"}                | ${createLine(0, "B1", "Stand #4, #Markt")}             | ${"B1: Stand #4, #Markt (A-01, 10:41:09 Uhr)"}
    ${"a time mark in the text"}                | ${createLine(0, "B1", "Siehe #00:09:00-0#.")}          | ${"B1: Siehe 00:09:00-0. (A-01, 10:41:09 Uhr)"}
    ${"time marks without space between"}       | ${createLine(0, "B1", "dort#00:09:00#00:10:00#")}      | ${"B1: dort 00:09:00 00:10:00# (A-01, 10:41:09 Uhr)"}
    ${"a time mark between doubled hash signs"} | ${createLine(0, "B1", "Siehe ##00:09:00-0##.")}        | ${"B1: Siehe 00:09:00-0. (A-01, 10:41:09 Uhr)"}
    ${"several lines, blank ones at the end"}   | ${createLine(0, "B1", "Eins.\r\nUm 10:40: zwei.\n\n")} | ${"B1: Eins.\nB1: Um 10:40: zwei. (A-01, 10:41:09 Uhr)"}
  `("writes $situation", async ({ entry, text }: { entry: SessionTranscriptEntry; text: string }) => {
    expect((await getChronology([entry, END]))[2]).toBe(`${text} #00:01:00-0#`);
  });

  it("keeps the time marks in order past midnight and where lines begin at the same moment", async () => {
    expect(
      await getChronology([
        createLine(1000, "B1", "Spät.", { plainTimeString: "23:59:59" }),
        createLine(3000, "I", "Früh.", { plainTimeString: "00:00:01" }),
        createLine(3000, "B1", "Ja.", { plainTimeString: "00:00:01" }),
      ]),
    ).toEqual([
      "Chronologie",
      "Beginn: Beginn der Montage #00:00:01-0#",
      "B1: Spät. (A-01, 23:59:59 Uhr) #00:00:03-0#",
      "I: Früh. (A-01, 00:00:01 Uhr) #00:00:03-0#",
      "B1: Ja. (A-01, 00:00:01 Uhr)",
    ]);
  });

  it("has a chronology without a time mark when there is no line", async () => {
    expect(await getChronology([])).toEqual(["Chronologie"]);
  });

  describe("with images", () => {
    const STILL: Still = { jpegData: Buffer.from("jpg"), width: 640, height: 400 };
    const createImageEntry = (imageCount: number, entry: Partial<SessionTranscriptEntry> = {}) =>
      createEntry({
        kind: "photo",
        head: "Foto F-001",
        body: "IMG_1.jpg",
        images: Array.from({ length: imageCount }, (_, index) => ({ sourceId: `photo-${index}` })),
        ...entry,
      });
    const diaryEntry = {
      kind: "diary",
      head: "Tagebuch T-01 · S. 1",
      body: "nur Scan",
      plainTimeString: "10:42 (notiert, bezieht sich auf ca. 10:27–10:42)",
    } as const;

    // MAXQDA counts everything behind a time mark to the next line; f4 leaves the images out, reads the line below them
    // on its own and cuts off a mark at its front.
    it.each`
      situation                         | entry                                | stills            | text
      ${"a photo"}                      | ${createImageEntry(1)}               | ${[STILL]}        | ${"Foto F-001: IMG_1.jpg\n[Bild]\nFoto F-001: (10:41:09 Uhr)"}
      ${"a stack of photos"}            | ${createImageEntry(2)}               | ${[STILL, STILL]} | ${"Foto F-001: IMG_1.jpg\n[Bild]\n[Bild]\nFoto F-001: (10:41:09 Uhr)"}
      ${"a diary entry"}                | ${createImageEntry(1, diaryEntry)}   | ${[STILL]}        | ${"Tagebuch T-01 · S. 1: nur Scan\n[Bild]\nTagebuch T-01 · S. 1: (10:42 Uhr, notiert, bezieht sich auf ca. 10:27–10:42 Uhr)"}
      ${"an image without text"}        | ${createImageEntry(1, { body: "" })} | ${[STILL]}        | ${"Foto F-001: \n[Bild]\nFoto F-001: (10:41:09 Uhr)"}
      ${"an image that is missing"}     | ${createImageEntry(1)}               | ${[null]}         | ${"Foto F-001: IMG_1.jpg\n[Scan nicht eingebettet, siehe Originaldatei]\nFoto F-001: (10:41:09 Uhr)"}
      ${"one image there, one missing"} | ${createImageEntry(2)}               | ${[STILL, null]}  | ${"Foto F-001: IMG_1.jpg\n[Bild]\n[Scan nicht eingebettet, siehe Originaldatei]\nFoto F-001: (10:41:09 Uhr)"}
    `(
      "writes $situation before the time and the time mark, all in one paragraph",
      async ({ entry, stills, text }: { entry: SessionTranscriptEntry; stills: (Still | null)[]; text: string }) => {
        expect(await getChronology([entry, END], new Map([[entry, stills]]))).toEqual([
          "Chronologie",
          "Beginn: Beginn der Montage #00:00:00-0#",
          `${text} #00:01:00-0#`,
          "Ende: Ende der Montage",
        ]);
      },
    );

    it("writes the image of the last line without a time mark", async () => {
      const photo = createImageEntry(1);
      expect((await getChronology([photo], new Map([[photo, [STILL]]]))).slice(2)).toEqual([
        "Foto F-001: IMG_1.jpg\n[Bild]\nFoto F-001: (10:41:09 Uhr)",
      ]);
    });

    it.each`
      shape                     | still                                      | size
      ${"a landscape photo"}    | ${{ ...STILL, width: 1600, height: 1000 }} | ${{ width: 420, height: 263 }}
      ${"a small image"}        | ${{ ...STILL, width: 200, height: 100 }}   | ${{ width: 200, height: 100 }}
      ${"a narrow, high frame"} | ${{ ...STILL, width: 400, height: 4000 }}  | ${{ width: 80, height: 800 }}
    `("fits $shape on a page", async ({ still, size }: { still: Still; size: { width: number; height: number } }) => {
      const photo = createImageEntry(1);
      const xml = getDocumentXml(
        await createSessionTranscriptDocx(createMockSessionTranscript([photo]), {
          mediaFileName: "m.mp4",
          isMontageVideoIncluded: true,
          stills: new Map([[photo, [still]]]),
        }),
      );
      const [, width, height] = /<wp:extent cx="(\d+)" cy="(\d+)"/.exec(xml)!;
      const EMU_PER_PX = 9525;
      expect({ width: Number(width) / EMU_PER_PX, height: Number(height) / EMU_PER_PX }).toEqual(size);
    });
  });

  it.each`
    situation                            | entry                                                                                                                                                                | text
    ${"the span of an interval"}         | ${{ kind: "card", head: "Leerlauf", plainTimeString: "23:58:00–00:10:00" }}                                                                                          | ${"Leerlauf: (23:58:00–00:10:00 Uhr)"}
    ${"the loud spots of an interval"}   | ${{ kind: "card", head: "Leerlauf", body: "A-01 lief weiter (Leerlauf). Prüfhinweis: laut um 10:41:09, 10:42:10" }}                                                  | ${"Leerlauf: A-01 lief weiter (Leerlauf). Prüfhinweis: laut um 10:41:09 Uhr, 10:42:10 Uhr (10:41:09 Uhr)"}
    ${"the span of an episode"}          | ${{ kind: "episode", head: "Episode 1", body: "10:41:09–10:55:00, Quellen: A-01" }}                                                                                  | ${"Episode 1: 10:41:09–10:55:00 Uhr, Quellen: A-01 (10:41:09 Uhr)"}
    ${"the time a decision settled on"}  | ${{ kind: "photo", head: "Foto F-001", body: "a.jpg. Zeit: Entschieden: EXIF gilt (10:41:09). Dateiname weicht ab (+1:00 min). Begründung: Uhr zeigt (10:40:00)." }} | ${"Foto F-001: a.jpg. Zeit: Entschieden: EXIF gilt (10:41:09 Uhr). Dateiname weicht ab (+1:00 min). Begründung: Uhr zeigt (10:40:00). (10:41:09 Uhr)"}
    ${"a time in a file name or a text"} | ${{ kind: "diary", head: "Tagebuch", body: "Volltext: Um 10:40 Regen, 11:00 Uhr Sonne" }}                                                                            | ${"Tagebuch: Volltext: Um 10:40 Regen, 11:00 Uhr Sonne (10:41:09 Uhr)"}
  `("writes “Uhr” behind $situation, and nowhere into what people wrote", async ({ entry, text }) => {
    expect((await getChronology([createEntry(entry), END]))[2]).toBe(`${text} #00:01:00-0#`);
  });

  it("writes “Uhr” behind the times of a context item, not into what someone entered", async () => {
    const contextItem: SessionTranscriptContext = {
      key: "k",
      contextPosition: 1,
      head: "Kontext · Plan von 10:00",
      details: " · entstanden: gegen 9:30 · notiert 10:05 · erwähnt um 10:24, 10:30",
      body: "Volltext: Treffen 10:15",
      images: [],
    };
    const docx = await createSessionTranscriptDocx(createMockSessionTranscript([END], [contextItem]), {
      mediaFileName: "m.mp4",
      isMontageVideoIncluded: true,
      stills: new Map(),
    });
    expect(getParagraphTexts(getDocumentXml(docx))).toEqual(
      expect.arrayContaining([
        "Kontext: Plan von 10:00 · entstanden: gegen 9:30 · notiert 10:05 Uhr · erwähnt um 10:24 Uhr, 10:30 Uhr",
        "Volltext: Treffen 10:15",
      ]),
    );
  });

  it("writes no time mark from the header details or the context as one", async () => {
    // Given: a title, a field of the session and a context item that each contain a time mark
    const sessionTranscript = createMockSessionTranscript(
      [END],
      [
        {
          key: "k",
          contextPosition: 1,
          head: "Kontext · #00:02:00-0#",
          details: " · #00:03:00-0#",
          body: "#00:04:00-0#",
          images: [],
        },
      ],
    );
    sessionTranscript.header.title = "Markt #00:05:00-0#";
    sessionTranscript.header.extra = { Notiz: "#00:06:00-0#" };
    // When: it is written, then the only time mark is that of the chronology
    const docx = await createSessionTranscriptDocx(sessionTranscript, {
      mediaFileName: "m.mp4",
      isMontageVideoIncluded: true,
      stills: new Map(),
    });
    const text = getParagraphTexts(getDocumentXml(docx)).join("\n");
    expect(text.match(/#[\d:-]+#/g)).toEqual(["#00:01:00-0#"]);
    expect(text).toContain("Notiz: 00:06:00-0");
  });
});

describe("Session transcript .docx: how the time marks are to be read", () => {
  const sessionTranscript = createMockSessionTranscript([createLine(6000, "B1", "Guten Morgen."), END]);

  it("says it above the chronology, in five short paragraphs", async () => {
    const { guide, start } = await getTimeMarkGuide(sessionTranscript, true);
    expect(start).toBeGreaterThan(0);
    expect(guide).toEqual([
      "So sind die Zeitmarken zu lesen",
      "Eine Zeitmarke steht zwischen zwei Rauten und nennt Stunden, Minuten, Sekunden und nach dem Bindestrich Zehntelsekunden. Sie zeigt auf eine Stelle im Video (oben „Mediendatei“), gezählt ab dessen Anfang.",
      "Jede Zeitmarke steht am Ende einer Zeile und gilt für die nächste Zeile. Hat eine Zeile Bilder, steht die Zeitmarke unter dem letzten Bild. Die erste steht hinter „Beginn der Montage“.",
      "Uhrzeiten im Text und in den Klammern sind keine Zeitmarken. Die Uhrzeit in der Klammer endet auf „Uhr“ und nennt, wann am Feldtag ihre Zeile beginnt.",
      "f4 liest jeden Umbruch als neue Zeile. Deshalb steht der Name vom Anfang der Zeile, etwa „B1“ oder „Foto F-001“, nach einem Umbruch manchmal noch einmal.",
      "Import in MAXQDA als „f4/f5-Transkript“. In f4 mit „Text öffnen“ öffnen und das vorgeschlagene Format mit Rauten und Zehnteln bestätigen.",
    ]);
  });

  it("says without the montage video in the folder that it is not there", async () => {
    const { guide } = await getTimeMarkGuide(sessionTranscript, false);
    expect(guide[1]).toMatch(/gezählt ab dessen Anfang\. Das Video liegt dieser Ausgabe nicht bei\.$/);
  });

  it.each([true, false])(
    "has no colon and no hash sign, which f4 would read as a speaker or a time mark (video: %s)",
    async (isIncluded) => {
      const { guide } = await getTimeMarkGuide(sessionTranscript, isIncluded);
      expect(guide.join("\n")).not.toMatch(/[:#]/);
    },
  );

  it("is left out where there is no line", async () => {
    expect((await getTimeMarkGuide(createMockSessionTranscript([]), true)).start).toBe(-1);
  });
});

describe("Session transcript .docx: line breaks", () => {
  it("puts a break in the same paragraph, not raw line breaks", async () => {
    // Given: a diary entry with three lines (LF and CRLF)
    const entry: SessionTranscriptEntry = {
      montageMs: 1000,
      kind: "diary",
      plainTimeString: "",
      head: "Tagebuch S. 1",
      body: "Volltext: a\nb\r\nc",
      images: [],
    };
    // When: the session transcript is written as .docx
    const xml = getDocumentXml(
      await createSessionTranscriptDocx(createMockSessionTranscript([entry]), {
        mediaFileName: "m.mp4",
        isMontageVideoIncluded: true,
        stills: new Map(),
      }),
    );
    // Then: two breaks in the same paragraph, no raw line endings
    expect(xml).toContain("<w:br/>");
    expect(xml.match(/<w:br\/>/g)).toHaveLength(2);
    expect(xml).not.toMatch(/<w:t[^>]*>[^<]*\n/);
    // One time mark, at the beginning of the montage: nothing follows the entry.
    expect(xml.match(/#00:00:01-0#/g)).toHaveLength(1);
    expect(xml).toContain("Volltext: a");
  });
});

describe("Session transcript .docx: context (issue #108)", () => {
  const line: SessionTranscriptEntry = {
    montageMs: 9 * 60_000,
    kind: "diary",
    plainTimeString: "10:24",
    head: "Tagebuch T-01 · S. 3",
    body: "Kurzform: Streit am Käsestand → Kontext: Karte 2: Standplan",
    images: [],
  };
  const map: SessionTranscriptContext = {
    key: "entry:karte",
    contextPosition: 1,
    head: "Kontext · Karte 2: Standplan",
    details: " · Tagebuch T-01 · S. 3 (Testperson A) · erwähnt um 10:24",
    body: "Kurzform: Standplan\nBrunnen",
    images: [],
  };
  const getText = (xml: string) => xml.replace(/<[^>]+>/g, "");

  it("is before the first time mark, without time mark, with headings", async () => {
    // When: a transcript with a map as context is written
    const xml = getDocumentXml(
      await createSessionTranscriptDocx(createMockSessionTranscript([line], [map]), {
        mediaFileName: "m.mp4",
        isMontageVideoIncluded: true,
        stills: new Map(),
      }),
    );
    // Then: context and headings are before the first time mark, themselves without time mark
    const text = getText(xml);
    const firstStamp = text.indexOf("#00:");
    expect(text.indexOf("Kontext: Karte 2: Standplan")).toBeGreaterThan(-1);
    expect(text.indexOf("Kontext: Karte 2: Standplan")).toBeLessThan(firstStamp);
    expect(text.indexOf("Chronologie")).toBeLessThan(firstStamp);
    expect(text).toContain("Kontext: 1 Stück ohne Zeitmarke, vor der Chronologie.");
    // The head contains the whole montage ID with all three blocks.
    expect(text).toContain("(Montage-ID FS-ABCD-EFGH-JKLM, ");
    // The context section carries no “#”.
    expect(text.slice(text.indexOf("Diese Stücke"), firstStamp)).not.toContain("#");
    expect(text.match(/#\d\d:\d\d:\d\d-\d#/g)).toHaveLength(1);
    // The reference stays in the paragraph of the entry.
    expect(text).toContain("Kurzform: Streit am Käsestand → Kontext: Karte 2: Standplan");
    expect(xml.match(/<w:br\/>/g)).toHaveLength(1);
  });

  it("without context: no heading “Kontext”, but “Chronologie” with the beginning of the montage", async () => {
    const text = getText(
      getDocumentXml(
        await createSessionTranscriptDocx(createMockSessionTranscript([line]), {
          mediaFileName: "m.mp4",
          isMontageVideoIncluded: true,
          stills: new Map(),
        }),
      ),
    );
    expect(text).toContain("ChronologieBeginn: Beginn der Montage #00:09:00-0#");
    expect(text).not.toContain("Diese Stücke");
  });
});

/** The paragraphs from the heading “Chronologie” on. */
async function getChronology(
  entries: SessionTranscriptEntry[],
  stills: Map<SessionTranscriptEntry, (Still | null)[]> = new Map(),
): Promise<string[]> {
  const docx = await createSessionTranscriptDocx(createMockSessionTranscript(entries), {
    mediaFileName: "m.mp4",
    isMontageVideoIncluded: true,
    stills,
  });
  const paragraphTexts = getParagraphTexts(getDocumentXml(docx));
  return paragraphTexts.slice(paragraphTexts.findIndex((paragraphText) => paragraphText.startsWith("Chronologie")));
}

/** The paragraphs between the header details and the first section after them. */
async function getTimeMarkGuide(sessionTranscript: SessionTranscript, isMontageVideoIncluded: boolean) {
  const options = { mediaFileName: "m.mp4", isMontageVideoIncluded, stills: new Map() };
  const paragraphTexts = getParagraphTexts(
    getDocumentXml(await createSessionTranscriptDocx(sessionTranscript, options)),
  );
  const start = paragraphTexts.indexOf("So sind die Zeitmarken zu lesen");
  const end = paragraphTexts.findIndex((paragraphText) => /^(Kontext|Chronologie)$/.test(paragraphText));
  return {
    guide: paragraphTexts.slice(start, end),
    textBeforeChronology: paragraphTexts.slice(0, end).join("\n"),
    start,
  };
}
