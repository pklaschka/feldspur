/**
 * Session transcript as .docx (`packages/media/src/docx.ts`): line breaks and the “Kontext” (context) section. The file
 * is unpacked and its XML checked; a hand-built session transcript serves as input.
 */
import { inflateRawSync } from "node:zlib";
import { describe, expect, it } from "vite-plus/test";
import { createSessionTranscriptDocx } from "../src/docx.ts";
import type { SessionTranscript, SessionTranscriptContext, SessionTranscriptEntry } from "../src/session-transcript.ts";

/** Only the part of SessionTranscript that createSessionTranscriptDocx reads. */
function fake(entries: SessionTranscriptEntry[], context: SessionTranscriptContext[] = []): SessionTranscript {
  return {
    header: {
      title: "Test",
      date: "2026-09-14",
      place: "",
      researchers: [],
      reference: null,
      sources: [],
      extra: {},
      montageId: "FS-ABCD-EFGH-JKLM",
      montageVideoId: "FS-ABCD-EFGH",
      modeLabel: "Echtzeit",
      ...(context.length ? { contextCount: context.length } : {}),
    },
    entries,
    context,
  } as unknown as SessionTranscript;
}

/** Read word/document.xml from the ZIP (sizes may only be in the data descriptor, hence the central directory). */
function getDocumentXml(buffer: Buffer): string {
  const end = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  let at = buffer.readUInt32LE(end + 16);
  while (buffer.readUInt32LE(at) === 0x02014b50) {
    const size = buffer.readUInt32LE(at + 20);
    const nameLen = buffer.readUInt16LE(at + 28);
    const extraLen = buffer.readUInt16LE(at + 30);
    const commentLen = buffer.readUInt16LE(at + 32);
    const local = buffer.readUInt32LE(at + 42);
    const name = buffer.subarray(at + 46, at + 46 + nameLen).toString("utf8");
    if (name === "word/document.xml") {
      const start = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28);
      return inflateRawSync(buffer.subarray(start, start + size)).toString("utf8");
    }
    at += 46 + nameLen + extraLen + commentLen;
  }
  throw new Error("document.xml missing");
}

describe("Session transcript .docx: line breaks", () => {
  it("puts a break in the same paragraph, not raw line breaks", async () => {
    // Given: a diary entry with three lines (LF and CRLF)
    const entry: SessionTranscriptEntry = {
      montageMs: 1000,
      kind: "diary",
      timeOfDay: "",
      head: "Tagebuch S. 1",
      body: "Volltext: a\nb\r\nc",
      images: [],
    };
    // When: the session transcript is written as .docx
    const xml = getDocumentXml(
      await createSessionTranscriptDocx(fake([entry]), { mediaFileName: "m.mp4", stills: new Map() }),
    );
    // Then: two breaks in the same paragraph, no raw line endings, one time mark
    expect(xml).toContain("<w:br/>");
    expect(xml.match(/<w:br\/>/g)).toHaveLength(2);
    expect(xml).not.toMatch(/<w:t[^>]*>[^<]*\n/);
    // One time mark per entry: the paragraph stays one.
    expect(xml.match(/#00:00:01-0#/g)).toHaveLength(1);
    expect(xml).toContain("Volltext: a");
  });
});

describe("Session transcript .docx: context (issue #108)", () => {
  const line: SessionTranscriptEntry = {
    montageMs: 9 * 60_000,
    kind: "diary",
    timeOfDay: "10:24",
    head: "Tagebuch T-01 · S. 3",
    body: "Kurzform: Streit am Käsestand → Kontext: Karte 2: Standplan",
    images: [],
  };
  const map: SessionTranscriptContext = {
    key: "entry:karte",
    position: 1,
    head: "Kontext · Karte 2: Standplan",
    details: " · Tagebuch T-01 · S. 3 (Testperson A) · erwähnt um 10:24",
    body: "Kurzform: Standplan\nBrunnen",
    images: [],
  };
  const getText = (xml: string) => xml.replace(/<[^>]+>/g, "");

  it("is before the first time mark, without time mark, with headings", async () => {
    // When: a transcript with a map as context is written
    const xml = getDocumentXml(
      await createSessionTranscriptDocx(fake([line], [map]), { mediaFileName: "m.mp4", stills: new Map() }),
    );
    // Then: context and headings are before the first time mark, themselves without time mark
    const t = getText(xml);
    const firstStamp = t.indexOf("#00:");
    expect(t.indexOf("Kontext · Karte 2: Standplan")).toBeGreaterThan(-1);
    expect(t.indexOf("Kontext · Karte 2: Standplan")).toBeLessThan(firstStamp);
    expect(t.indexOf("Chronologie")).toBeLessThan(firstStamp);
    expect(t).toContain("Kontext: 1 Stück ohne Zeitmarke, vor der Chronologie.");
    // The head contains the whole montage ID with all three blocks.
    expect(t).toContain("(Montage-ID FS-ABCD-EFGH-JKLM, ");
    // The context section carries no “#”.
    expect(t.slice(t.indexOf("Diese Stücke"), firstStamp)).not.toContain("#");
    expect(t.match(/#\d\d:\d\d:\d\d-\d#/g)).toHaveLength(1);
    // Reference in the same paragraph as the time mark.
    expect(t).toContain("Kurzform: Streit am Käsestand → Kontext: Karte 2: Standplan");
    expect(xml.match(/<w:br\/>/g)).toHaveLength(1);
  });

  it("without context: no heading “Kontext” or “Chronologie”", async () => {
    const t = getText(
      getDocumentXml(await createSessionTranscriptDocx(fake([line]), { mediaFileName: "m.mp4", stills: new Map() })),
    );
    expect(t).not.toContain("Chronologie");
    expect(t).not.toContain("Diese Stücke");
  });
});
