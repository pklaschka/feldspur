/**
 * What f4 and MAXQDA make of the session transcript (`packages/media/src/export/documents/f4-transcript.ts`), imitated on the finished
 * .docx. f4, as seen in an export of 24.12.2026: every line break begins a paragraph, images are left out, an early colon
 * ends the name of a speaker, and a time mark counts at the end of a paragraph behind some text. MAXQDA: what follows a
 * time mark belongs to the next line.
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

const STILL: Still = { jpegData: Buffer.from("jpg"), width: 640, height: 400 };
const TIME_MARK_PATTERN = /#\d{2}:\d{2}:\d{2}-\d#/g;

/** The names that Feldspur writes before a colon itself; the others are the speakers and labels of each test. */
const FELDSPUR_NAMES = [
  "Einsatz",
  "Feldtag",
  "Forschende",
  "Referenzuhr",
  "Mediendatei",
  "Quellen",
  "Kontext",
  "Beginn",
  "Ende",
  "Mitschrift",
  "Volltext",
  "Kurzform",
  "Bildbeschreibung",
  "Randnotiz",
  "Stapel aus 3 Fotos, weitere",
];

const DIARY = {
  kind: "diary",
  head: "Tagebuch T-01 · S. 3 (Block: A5, Testperson A)",
  diaryDeviceAndPersonName: "Block: A5, Testperson A",
  plainTimeString: "10:42 (notiert, bezieht sich auf ca. 10:27–10:42)",
} as const;

describe("Session transcript in f4", () => {
  it.each`
    situation                               | entry                                                                                                                                                                        | names                       | f4Paragraphs
    ${"a time of day at the front"}         | ${createLine(0, "B1", "Morgens.\n11:00 Fütterung\nDanach Pause.\nEnde.")}                                                                                                    | ${["B1"]}                   | ${["B1: Morgens.", "B1: 11:00 Fütterung", "Danach Pause.", "B1: Ende. (A-01, 10:41:09 Uhr) #00:01:00-0#"]}
    ${"a colon in a sentence, CRLF"}        | ${createLine(0, "B1", "Ja.\r\nUnd dann sagte sie: nein\r\nSo war es.")}                                                                                                      | ${["B1"]}                   | ${["B1: Ja.", "B1: Und dann sagte sie: nein", "B1: So war es. (A-01, 10:41:09 Uhr) #00:01:00-0#"]}
    ${"a web address and a colon last"}     | ${createLine(0, "B1", "Siehe\nhttps://example.org/a\nNämlich:")}                                                                                                             | ${["B1"]}                   | ${["B1: Siehe", "B1: https://example.org/a", "B1: Nämlich: (A-01, 10:41:09 Uhr) #00:01:00-0#"]}
    ${"blank lines, also at front and end"} | ${createLine(0, "B1", "\n\nUm 10:40\n\nSchluss\n\n")}                                                                                                                        | ${["B1"]}                   | ${["B1:", "B1: Um 10:40", "B1: Schluss (A-01, 10:41:09 Uhr) #00:01:00-0#"]}
    ${"other kinds of line breaks"}         | ${createLine(0, "B1", "a\r10:40 b\u202810:41 c\v10:42 d")}                                                                                                                   | ${["B1"]}                   | ${["B1: a", "B1: 10:40 b", "B1: 10:41 c", "B1: 10:42 d (A-01, 10:41:09 Uhr) #00:01:00-0#"]}
    ${"the speaker typed once more"}        | ${createLine(0, "B1", "Ja.\nB1: Nein.")}                                                                                                                                     | ${["B1"]}                   | ${["B1: Ja.", "B1: Nein. (A-01, 10:41:09 Uhr) #00:01:00-0#"]}
    ${"a name nobody speaks under"}         | ${createLine(0, "B1", "Ja.\nI: Wirklich?\nJa.")}                                                                                                                             | ${["B1"]}                   | ${["B1: Ja.", "B1: I: Wirklich?", "B1: Ja. (A-01, 10:41:09 Uhr) #00:01:00-0#"]}
    ${"a speaker with a colon and a break"} | ${createLine(0, "Gast: 10:40\nTisch:", "Ja.\nUm 11:00.")}                                                                                                                    | ${["Gast. 10.40 Tisch"]}    | ${["Gast. 10.40 Tisch: Ja.", "Gast. 10.40 Tisch: Um 11:00. (A-01, 10:41:09 Uhr) #00:01:00-0#"]}
    ${"a speaker that is only a colon"}     | ${createLine(0, ":", "Ja.")}                                                                                                                                                 | ${[]}                       | ${["Mitschrift: Ja. (A-01, 10:41:09 Uhr) #00:01:00-0#"]}
    ${"a line without a speaker"}           | ${createLine(0, "", "10:40 los\n10:41 da")}                                                                                                                                  | ${[]}                       | ${["Mitschrift: 10:40 los", "Mitschrift: 10:41 da (A-01, 10:41:09 Uhr) #00:01:00-0#"]}
    ${"a stack of photos with description"} | ${createPhoto(3, "a.jpg. Zeit: Metadaten\nStapel aus 3 Fotos, weitere: F-002 b.jpg, F-003 c.jpg\nBildbeschreibung: Stand\nUhr zeigt 10:40\nRechts Obst")}                    | ${["Foto F-001"]}           | ${["Foto F-001: a.jpg. Zeit: Metadaten", "Stapel aus 3 Fotos, weitere: F-002 b.jpg, F-003 c.jpg", "Bildbeschreibung: Stand", "Foto F-001: Uhr zeigt 10:40", "Rechts Obst", "Foto F-001: (10:41:09 Uhr) #00:01:00-0#"]}
    ${"a diary entry with margin notes"}    | ${createEntry({ ...DIARY, body: "Volltext: Regen.\n11:00 Sonne\nWarm. → Kontext: Karte 2: Plan\nRandnotiz: Kurzform: später\n12:00 Wind", images: [{ sourceId: "scan" }] })} | ${["Tagebuch T-01 · S. 3"]} | ${["Tagebuch T-01 · S. 3: Volltext: Regen.", "Tagebuch T-01 · S. 3: 11:00 Sonne", "Tagebuch T-01 · S. 3: Warm. → Kontext: Karte 2: Plan", "Randnotiz: Kurzform: später", "Tagebuch T-01 · S. 3: 12:00 Wind", "Tagebuch T-01 · S. 3: (Block: A5, Testperson A, 10:42 Uhr, notiert, bezieht sich auf ca. 10:27–10:42 Uhr) #00:01:00-0#"]}
    ${"a margin note in the last line"}     | ${createEntry({ ...DIARY, body: "nur Scan\nRandnotiz: nur Scan" })}                                                                                                          | ${["Tagebuch T-01 · S. 3"]} | ${["Tagebuch T-01 · S. 3: nur Scan", "Randnotiz: nur Scan (Block: A5, Testperson A, 10:42 Uhr, notiert, bezieht sich auf ca. 10:27–10:42 Uhr) #00:01:00-0#"]}
  `(
    "reads no false speaker and every time mark in $situation",
    async ({
      entry,
      names,
      f4Paragraphs,
    }: {
      entry: SessionTranscriptEntry;
      names: string[];
      f4Paragraphs: string[];
    }) => {
      const stills = new Map([[entry, entry.images.map(() => STILL)]]);
      const all = toF4Paragraphs(await getDocxParagraphs(createMockSessionTranscript([entry, END]), stills));
      expect(findF4Misreadings(all, names)).toEqual([]);
      expect(all.slice(all.indexOf("Chronologie"))).toEqual([
        "Chronologie",
        "Beginn: Beginn der Montage #00:00:00-0#",
        ...f4Paragraphs,
        "Ende: Ende der Montage",
      ]);
    },
  );

  it("reads the speakers of a dialogue typed into one transcript line, each under the own name", async () => {
    // Given: a line of B1 with answers of I, who speaks elsewhere in the session transcript, and of nobody known
    const entries = [
      createLine(0, "B1", "Seit wann?\nI: Wirklich?\nI : Um 10:40?\nB1: Ja.\nGast: Nein.\nI: Gut."),
      createLine(30_000, "I", "Danke.\nB1: Gern."),
      createEntry({ ...DIARY, montageMs: 40_000, body: "Volltext: Gespräch\nI: Wirklich?" }),
      END,
    ];
    const f4Paragraphs = toF4Paragraphs(await getDocxParagraphs(createMockSessionTranscript(entries)));
    // Then: the lines of I and B1 stay as typed, also the last one before source and time mark
    expect(findF4Misreadings(f4Paragraphs, ["B1", "I", "Tagebuch T-01 · S. 3"])).toEqual([]);
    expect(f4Paragraphs.slice(f4Paragraphs.indexOf("Chronologie") + 2)).toEqual([
      "B1: Seit wann?",
      "I: Wirklich?",
      // Typed differently from the speaker's name: f4 may not recognize it as “I”, so the name of the line is put in
      // front.
      "B1: I : Um 10:40?",
      "B1: Ja.",
      // Nobody speaks as “Gast” in this session transcript: f4 would count a speaker Feldspur does not know.
      "B1: Gast: Nein.",
      "I: Gut. (A-01, 10:41:09 Uhr) #00:00:30-0#",
      "I: Danke.",
      "B1: Gern. (A-01, 10:41:09 Uhr) #00:00:40-0#",
      // What a diary entry says is no transcript: the name of the entry is put in front there.
      "Tagebuch T-01 · S. 3: Volltext: Gespräch",
      "Tagebuch T-01 · S. 3: I: Wirklich? (Block: A5, Testperson A, 10:42 Uhr, notiert, bezieht sich auf ca. 10:27–10:42 Uhr) #00:01:00-0#",
      "Ende: Ende der Montage",
    ]);
  });

  it("reads the note for a missing image as text and the line below it with its name", async () => {
    const photo = createPhoto(2, "a.jpg");
    const f4Paragraphs = toF4Paragraphs(
      await getDocxParagraphs(createMockSessionTranscript([photo, END]), new Map([[photo, [null, STILL]]])),
    );
    expect(findF4Misreadings(f4Paragraphs, ["Foto F-001"])).toEqual([]);
    expect(f4Paragraphs.slice(-4)).toEqual([
      "Foto F-001: a.jpg",
      "[Scan nicht eingebettet, siehe Originaldatei]",
      "Foto F-001: (10:41:09 Uhr) #00:01:00-0#",
      "Ende: Ende der Montage",
    ]);
  });

  it("reads no false speaker before the chronology, whatever was typed there", async () => {
    // Given: title, place, fields and context with times, colons and line breaks
    const contextItems: SessionTranscriptContext[] = [
      {
        key: "plan",
        contextPosition: 1,
        head: "Kontext · Plan\nvon 10:00",
        details: " · Text ohne Scan · entstanden: gegen\n9:30 · notiert 13:05 · erwähnt um 10:24, 10:30",
        body: "Volltext: Treffen\n10:15 am Brunnen\nMitbringen:\nObst",
        images: [],
      },
      { key: "scan", contextPosition: 2, head: "Kontext · Standplan", details: "", body: "nur Scan", images: [] },
    ];
    const sessionTranscript = createMockSessionTranscript([createLine(0, "B1", "Ja."), END], contextItems);
    Object.assign(sessionTranscript.header, {
      title: "Markt 10:30\nBrunnen",
      place: "Halle: Süd",
      extra: { "Treff 9:45": "Tor 2\n10:00 Halle", Wetter: "sonnig" },
    });
    const f4Paragraphs = toF4Paragraphs(await getDocxParagraphs(sessionTranscript));
    // Then: only names we chose come before a colon
    expect(findF4Misreadings(f4Paragraphs, ["B1", "Treff 9.45", "Wetter"])).toEqual([]);
    expect(f4Paragraphs).toEqual(
      expect.arrayContaining([
        "Einsatz: Markt 10:30 Brunnen · 14.09.2026",
        "Feldtag: 14.09.2026, Halle: Süd",
        "Treff 9.45: Tor 2 10:00 Halle",
        "Kontext: Plan von 10:00 · Text ohne Scan · entstanden: gegen 9:30 · notiert 13:05 Uhr · erwähnt um 10:24 Uhr, 10:30 Uhr",
        "Volltext: Treffen",
        "Volltext: 10:15 am Brunnen",
        "Volltext: Mitbringen:",
        "Obst",
        "Kontext: Standplan",
        "nur Scan",
      ]),
    );
  });

  it("leaves a title without a colon as it is, and has no beginning of the montage where there is no line", async () => {
    const f4Paragraphs = toF4Paragraphs(await getDocxParagraphs(createMockSessionTranscript([])));
    expect(findF4Misreadings(f4Paragraphs, [])).toEqual([]);
    expect(f4Paragraphs[0]).toBe("Test · 14.09.2026");
    expect(f4Paragraphs.at(-1)).toBe("Chronologie");
  });

  it("notices the misreadings of 24.12.2026", () => {
    expect(
      findF4Misreadings(
        ["Chronologie #00:00:00-0#", "(10:41:12 Uhr) #00:00:32-0#", "B1: #00:00:10-0#", "#00:00:10-0#"],
        ["B1"],
      ).length,
    ).toBeGreaterThanOrEqual(4);
  });
});

describe("Session transcript in MAXQDA", () => {
  it("has one paragraph per line, its images before the one time mark, which is that of the next line", async () => {
    // Given: lines with breaks, images and a repeated head
    const entries = [
      createLine(1000, "B1", "Eins.\n11:00 zwei."),
      createPhoto(2, "a.jpg\nBildbeschreibung: Stand", { montageMs: 4000 }),
      createEntry({ ...DIARY, montageMs: 9500, body: "Volltext: a\n10:40 b", images: [{ sourceId: "scan" }] }),
      createLine(9500, "I", "Ja."),
      END,
    ];
    const stills = new Map(entries.map((entry) => [entry, entry.images.map(() => STILL)]));
    // When: the paragraphs are read whole, as MAXQDA does
    const docxParagraphs = await getDocxParagraphs(createMockSessionTranscript(entries), stills);
    const chronology = docxParagraphs.slice(docxParagraphs.indexOf("Chronologie") + 1);
    // Then: each has the time mark of the next line at its very end, and no other
    expect(chronology.map((docxParagraph) => docxParagraph.match(TIME_MARK_PATTERN))).toEqual([
      ["#00:00:01-0#"],
      ["#00:00:04-0#"],
      ["#00:00:09-5#"],
      ["#00:00:09-5#"],
      ["#00:01:00-0#"],
      null,
    ]);
    for (const docxParagraph of chronology.slice(0, -1)) expect(docxParagraph).toMatch(/#$/);
    // And: every line has its own images
    expect(chronology.map((docxParagraph) => docxParagraph.split("[Bild]").length - 1)).toEqual([0, 0, 2, 1, 0, 0]);
    // And: before the chronology there is no time mark
    expect(docxParagraphs.slice(0, docxParagraphs.indexOf("Chronologie")).join("\n")).not.toMatch(TIME_MARK_PATTERN);
  });
});

/** The paragraphs of the .docx, each still with the line breaks in it. */
async function getDocxParagraphs(
  sessionTranscript: SessionTranscript,
  stills: Map<SessionTranscriptEntry, (Still | null)[]> = new Map(),
): Promise<string[]> {
  const docx = await createSessionTranscriptDocx(sessionTranscript, {
    mediaFileName: "m.mp4",
    isMontageVideoIncluded: true,
    stills,
  });
  return getParagraphTexts(getDocumentXml(docx));
}

/** The paragraphs as f4 has them: split at every line break, without images. */
function toF4Paragraphs(docxParagraphs: string[]) {
  return docxParagraphs
    .flatMap((docxParagraph) => docxParagraph.split(/[\n\r\v\f\u0085\u2028\u2029]/))
    .map((f4Paragraph) => f4Paragraph.replaceAll("[Bild]", "").trim())
    .filter(Boolean);
}

/** Everything f4 would read wrongly: a speaker nobody chose, a time mark it does not recognise. */
function findF4Misreadings(f4Paragraphs: string[], names: string[]): string[] {
  return f4Paragraphs.flatMap((f4Paragraph) => {
    const misreadings: string[] = [];
    if (f4Paragraph.includes(":") && ![...FELDSPUR_NAMES, ...names].includes(f4Paragraph.split(":")[0]!))
      misreadings.push(`false speaker: ${f4Paragraph}`);
    const timeMarks = f4Paragraph.match(TIME_MARK_PATTERN) ?? [];
    if (timeMarks.length > 1) misreadings.push(`several time marks: ${f4Paragraph}`);
    if (timeMarks.length && !/^[^:]+: .*[^\s:] #\d{2}:\d{2}:\d{2}-\d#$/.test(f4Paragraph))
      misreadings.push(`time mark not at the end behind some text: ${f4Paragraph}`);
    return misreadings;
  });
}

function createPhoto(imageCount: number, body: string, entry: Partial<SessionTranscriptEntry> = {}) {
  return createEntry({
    kind: "photo",
    head: "Foto F-001",
    body,
    images: Array.from({ length: imageCount }, (_, index) => ({ sourceId: `photo-${index}` })),
    ...entry,
  });
}
