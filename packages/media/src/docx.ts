/**
 * Session transcript as .docx for MAXQDA. Timestamps in the format #hh:mm:ss-z# (recognized in Zuri's test),
 * each line a paragraph of its own, images directly below their line.
 *
 * Context: “Ausgeben” (export) step. `exportSession` (`packages/media/src/export.ts`) calls
 * `createSessionTranscriptDocx`. Content and order are already fixed (`SessionTranscript` from
 * `packages/media/src/session-transcript.ts`); only the Word file is made from it here. The viewer shows the same lines
 * (`packages/media/src/viewer/html.ts`).
 */
import { AlignmentType, Document, HeadingLevel, ImageRun, Packer, Paragraph, TextRun } from "docx";
import {
  formatTimeMark,
  type ImageRef,
  type SessionTranscript,
  type SessionTranscriptContext,
  type SessionTranscriptEntry,
} from "./session-transcript.ts";
import { getSessionProperty } from "./export-identity.ts";
import type { Still } from "./stills.ts";

export interface DocxOptions {
  /** File name of the montage video the timestamps refer to. */
  mediaFileName: string;
  /** Stills per entry (same order as entry.images); null = cannot be displayed. */
  stills: Map<SessionTranscriptEntry, (Still | null)[]>;
  /** Stills per context item (same order as images). */
  contextStills?: Map<SessionTranscriptContext, (Still | null)[]>;
  /** Width of the images in the document in px (96 dpi). */
  imageWidth?: number;
}

/**
 * Heading colours per kind of entry (hex without #). The preview in the app uses the same values for the light theme
 * (`apps/desktop/src/renderer/styles/tokens.css`, `--session-transcript-…-color`); no test ties them, so a change goes
 * into both by hand.
 */
export const SESSION_TRANSCRIPT_KIND_COLOR: Partial<Record<SessionTranscriptEntry["kind"], string>> = {
  card: "6B7A80",
  episode: "1D2B33",
  start: "2A52BE",
  photo: "8A4FBF",
  diary: "A8571F",
  sync: "107A5F",
};
/**
 * Colour of a context item's heading line (like episodes: ink, neutral). Preview: --session-transcript-context-color.
 */
export const SESSION_TRANSCRIPT_CONTEXT_COLOR = "1D2B33";
/** Colour of the time of day after the timestamp and of the heading lines. */
export const SESSION_TRANSCRIPT_PLAIN_TIME_COLOR = "5F6B73";

/** One line of the chronology: timestamp, time of day, heading and text in one paragraph, its images below. */
function toEntryParagraphs(entry: SessionTranscriptEntry, stills: (Still | null)[], width: number): Paragraph[] {
  const runs: TextRun[] = [new TextRun({ text: `${formatTimeMark(entry.montageMs)} ` })];
  if (entry.plainTimeString)
    runs.push(new TextRun({ text: `Uhrzeit ${entry.plainTimeString} · `, color: SESSION_TRANSCRIPT_PLAIN_TIME_COLOR }));
  if (entry.head) {
    runs.push(
      new TextRun({
        text: entry.kind === "line" ? `${entry.head} · ` : `${entry.head}: `,
        bold: entry.kind !== "line",
        color: SESSION_TRANSCRIPT_KIND_COLOR[entry.kind],
      }),
    );
  }
  // Line breaks in the text as a break within the same paragraph: raw in <w:t> Word and MAXQDA read them as
  // spaces, a paragraph of its own would get a second timestamp.
  entry.body
    .split(/\r?\n/)
    .forEach((line, index) =>
      runs.push(new TextRun({ text: line, italics: entry.kind === "card", break: index > 0 ? 1 : undefined })),
    );
  const out = [new Paragraph({ children: runs, spacing: { before: entry.kind === "episode" ? 240 : 60 } })];
  out.push(...toImageParagraphs(entry.images, stills, width));
  return out;
}

/** One paragraph per image; if the still is missing (null), a note pointing to the original file stands there. */
function toImageParagraphs(images: ImageRef[], stills: (Still | null)[], width: number): Paragraph[] {
  const out: Paragraph[] = [];
  images.forEach((ref, index) => {
    const still = stills[index];
    if (!still) {
      out.push(
        new Paragraph({
          children: [
            new TextRun({
              text: `[Scan ${ref.diaryEntryFrame ? `S. ${ref.diaryEntryFrame.scanPageIndex + 1} ` : ""}nicht eingebettet, siehe Originaldatei]`,
              italics: true,
              color: "6B7A80",
            }),
          ],
        }),
      );
      return;
    }
    const stillWidth = Math.min(width, still.width);
    out.push(
      new Paragraph({
        children: [
          new ImageRun({
            type: "jpg",
            data: still.data,
            transformation: { width: stillWidth, height: Math.round((still.height / still.width) * stillWidth) },
            ...(ref.imageDescription
              ? { altText: { name: "Bild", title: "", description: ref.imageDescription } }
              : {}),
          }),
        ],
      }),
    );
  });
  return out;
}

/** A context item: heading line without timestamp, images, text with soft line breaks. */
function toContextParagraphs(context: SessionTranscriptContext, stills: (Still | null)[], width: number): Paragraph[] {
  const out = [
    new Paragraph({
      spacing: { before: 200 },
      children: [
        new TextRun({ text: context.head, bold: true, color: SESSION_TRANSCRIPT_CONTEXT_COLOR }),
        ...(context.details
          ? [new TextRun({ text: context.details, color: SESSION_TRANSCRIPT_PLAIN_TIME_COLOR })]
          : []),
      ],
    }),
    ...toImageParagraphs(context.images, stills, width),
  ];
  if (context.body)
    out.push(
      new Paragraph({
        children: context.body
          .split(/\r?\n/)
          .map((line, index) => new TextRun({ text: line, break: index > 0 ? 1 : undefined })),
      }),
    );
  return out;
}

/** Section “Kontext” before the first timestamp; nothing without context (the document stays as before). */
function toContextSection(sessionTranscript: SessionTranscript, options: DocxOptions, width: number): Paragraph[] {
  if (!sessionTranscript.context.length) return [];
  return [
    new Paragraph({ text: "Kontext", heading: HeadingLevel.HEADING_2 }),
    new Paragraph({
      children: [
        new TextRun({
          text: "Diese Stücke gehören nicht in die Chronologie und haben keine Zeitmarke.",
          color: SESSION_TRANSCRIPT_PLAIN_TIME_COLOR,
          size: 20,
        }),
      ],
    }),
    ...sessionTranscript.context.flatMap((contextItem) =>
      toContextParagraphs(contextItem, options.contextStills?.get(contextItem) ?? [], width),
    ),
    new Paragraph({ text: "" }),
    new Paragraph({ text: "Chronologie", heading: HeadingLevel.HEADING_2 }),
  ];
}

/** Note line in the header if there is context. */
export function formatContextHeaderLine(count: number | undefined): string {
  if (!count) return "";
  return `Kontext: ${count} ${count === 1 ? "Stück" : "Stücke"} ohne Zeitmarke, vor der Chronologie.`;
}

/** The whole document as bytes: title, header details, section “Kontext” (if present), then chronology. */
export async function createSessionTranscriptDocx(
  sessionTranscript: SessionTranscript,
  options: DocxOptions,
): Promise<Buffer> {
  const header = sessionTranscript.header;
  const [year, month, day] = header.date.split("-");
  const meta = [
    `Feldtag: ${day}.${month}.${year}${header.place ? `, ${header.place}` : ""}`,
    header.researchers.length ? `Forschende: ${header.researchers.join(", ")}` : "",
    header.reference ? `Referenzuhr: ${header.reference}` : "",
    `Mediendatei: ${options.mediaFileName} (Montage-ID ${header.montageId}, ${header.montageModeLabel})`,
    header.sources.length ? `Quellen: ${header.sources.join(", ")}` : "",
    ...Object.entries(header.extra)
      .filter(([, value]) => value.trim())
      .map(([key, value]) => `${key}: ${value}`),
    ...(header.dataset ?? []).map(([key, value]) => `${key}: ${value}`),
    formatContextHeaderLine(header.contextCount),
    "Zeitmarken = Stelle im Montagevideo; die Uhrzeit steht jeweils dahinter.",
  ].filter(Boolean);
  const width = options.imageWidth ?? 420;
  const document = new Document({
    creator: "Feldspur",
    title: `${header.title} ${header.date}`,
    customProperties: [getSessionProperty(sessionTranscript.input.session.id)],
    styles: { default: { document: { run: { font: "Calibri", size: 22 } } } },
    sections: [
      {
        children: [
          new Paragraph({ text: `${header.title} · ${day}.${month}.${year}`, heading: HeadingLevel.HEADING_1 }),
          ...meta.map(
            (text) =>
              new Paragraph({
                children: [new TextRun({ text, color: SESSION_TRANSCRIPT_PLAIN_TIME_COLOR, size: 20 })],
                alignment: AlignmentType.LEFT,
              }),
          ),
          new Paragraph({ text: "" }),
          ...toContextSection(sessionTranscript, options, width),
          ...sessionTranscript.entries.flatMap((entry) =>
            toEntryParagraphs(entry, options.stills.get(entry) ?? [], width),
          ),
        ],
      },
    ],
  });
  return Packer.toBuffer(document);
}
