/**
 * Hand-built session transcripts for the tests of the .docx (`docx.test.ts`, `f4-transcript.test.ts`), and its text read
 * back from the unpacked XML.
 */
import { inflateRawSync } from "node:zlib";
import type {
  SessionTranscript,
  SessionTranscriptContext,
  SessionTranscriptEntry,
} from "../../../src/session-transcript/session-transcript-model.shared.ts";

export const END = createEntry({
  montageMs: 60_000,
  kind: "end",
  plainTimeString: "",
  head: "Ende",
  body: "Ende der Montage",
});

/** Only the part of SessionTranscript that createSessionTranscriptDocx reads. */
export function createMockSessionTranscript(
  entries: SessionTranscriptEntry[],
  context: SessionTranscriptContext[] = [],
): SessionTranscript {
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
      montageModeLabel: "Echtzeit",
      ...(context.length ? { contextCount: context.length } : {}),
    },
    entries,
    context,
    timelineInput: { session: { id: "session-1" } },
  } as unknown as SessionTranscript;
}

/** Read word/document.xml from the ZIP (sizes may only be in the data descriptor, hence the central directory). */
export function getDocumentXml(buffer: Buffer): string {
  const end = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  let offset = buffer.readUInt32LE(end + 16);
  while (buffer.readUInt32LE(offset) === 0x02014b50) {
    const size = buffer.readUInt32LE(offset + 20);
    const nameLen = buffer.readUInt16LE(offset + 28);
    const extraLen = buffer.readUInt16LE(offset + 30);
    const commentLen = buffer.readUInt16LE(offset + 32);
    const local = buffer.readUInt32LE(offset + 42);
    const name = buffer.subarray(offset + 46, offset + 46 + nameLen).toString("utf8");
    if (name === "word/document.xml") {
      const start = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28);
      return inflateRawSync(buffer.subarray(start, start + size)).toString("utf8");
    }
    offset += 46 + nameLen + extraLen + commentLen;
  }
  throw new Error("document.xml missing");
}

/** The paragraphs of the document as text, soft line breaks as “\n”, images as “[Bild]”; without empty paragraphs. */
export function getParagraphTexts(xml: string): string[] {
  return xml
    .split("</w:p>")
    .map((paragraphXml) =>
      paragraphXml
        .replaceAll("<w:br/>", "\n")
        .replaceAll("<w:drawing>", "[Bild]")
        .replace(/<[^>]+>/g, "")
        .replaceAll("&quot;", '"')
        .replaceAll("&amp;", "&"),
    )
    .filter(Boolean);
}

export function createEntry(entry: Partial<SessionTranscriptEntry>): SessionTranscriptEntry {
  return {
    montageMs: 0,
    kind: "line",
    plainTimeString: "10:41:09",
    head: "",
    body: "",
    images: [],
    ...entry,
  };
}
export function createLine(
  montageMs: number,
  speaker: string,
  text: string,
  entry: Partial<SessionTranscriptEntry> = {},
) {
  return createEntry({ montageMs, head: "A-01", body: speaker ? `${speaker}: ${text}` : text, speaker, ...entry });
}
