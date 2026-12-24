/**
 * Session transcript as .docx for f4 and MAXQDA: an f4 transcript (`f4-transcript.ts`) with time marks of the format
 * #hh:mm:ss-z#, each line a paragraph of its own together with its images.
 *
 * Context: export of a session. `export-writers.ts` calls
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
import {
  formatContextDetailsForDocument,
  getTimeMarkGuide,
  toF4TranscriptLine,
  toTextWithoutTimeMarks,
} from "./f4-transcript.ts";
import { getSessionProperty } from "./export-identity.ts";
import type { Still } from "./stills.ts";

export interface DocxOptions {
  /** File name of the montage video the timestamps refer to. */
  mediaFileName: string;
  /** Whether the montage video lies in the same folder; the text on the time marks says so if not. */
  isMontageVideoIncluded: boolean;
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
/** Colour of source and time of day behind the text and of the heading lines. */
export const SESSION_TRANSCRIPT_PLAIN_TIME_COLOR = "5F6B73";

/** The time mark at the end of a paragraph: where in the video the line after it begins. Nothing if none follows. */
const toTimeMarkRuns = (nextEntry: SessionTranscriptEntry | undefined): TextRun[] =>
  nextEntry ? [new TextRun({ text: ` ${formatTimeMark(nextEntry.montageMs)}` })] : [];

/**
 * One line of the chronology as one paragraph: head, text, its images, then source with time of day and the time mark.
 * MAXQDA counts what stands behind the time mark to the next line, so the images stand before it. Source and time
 * stand below them, so that the time mark is not at the front of a line in f4, which leaves the images out.
 *
 * @param nextEntry The line after it, whose time mark ends the paragraph; undefined for the last one.
 */
function toEntryParagraph(
  entry: SessionTranscriptEntry,
  nextEntry: SessionTranscriptEntry | undefined,
  stills: (Still | null)[],
  width: number,
): Paragraph {
  const { head, text, reference } = toF4TranscriptLine(entry);
  const imageRuns = toImageRuns(entry.images, stills, width);
  const runs = [
    new TextRun({ text: `${head}: `, bold: entry.kind !== "line", color: SESSION_TRANSCRIPT_KIND_COLOR[entry.kind] }),
    // Line breaks in the text as a break within the same paragraph: raw in <w:t> Word and MAXQDA read them as
    // spaces, and a paragraph of its own would be a line without a time mark.
    ...text
      .split(/\r?\n/)
      .map(
        (textLine, index) =>
          new TextRun({ text: textLine, italics: entry.kind === "card", break: index > 0 ? 1 : undefined }),
      ),
    ...imageRuns.flatMap((imageRun) => [new TextRun({ break: 1 }), imageRun]),
    ...(reference
      ? [
          new TextRun({
            text: text && !imageRuns.length ? ` ${reference}` : reference,
            break: imageRuns.length ? 1 : undefined,
            color: SESSION_TRANSCRIPT_PLAIN_TIME_COLOR,
          }),
        ]
      : []),
    ...toTimeMarkRuns(nextEntry),
  ];
  return new Paragraph({ children: runs, spacing: { before: entry.kind === "episode" ? 240 : 60 } });
}

/** Section “Chronologie”: its heading carries the time mark of the first line, each line that of the one after it. */
function toChronologySection(entries: SessionTranscriptEntry[], options: DocxOptions, width: number): Paragraph[] {
  return [
    new Paragraph({
      heading: HeadingLevel.HEADING_2,
      children: [new TextRun({ text: "Chronologie" }), ...toTimeMarkRuns(entries[0])],
    }),
    ...entries.map((entry, index) =>
      toEntryParagraph(entry, entries[index + 1], options.stills.get(entry) ?? [], width),
    ),
  ];
}

/** Greatest height of an image in px: with a line of text above and below it still fits on a page (A4, 930 px). */
const MAX_IMAGE_HEIGHT = 800;

/** Size of a still in the document: at most `width` wide and `MAX_IMAGE_HEIGHT` high, never enlarged. */
function getImageSize(still: Still, width: number): { width: number; height: number } {
  const scale = Math.min(1, width / still.width, MAX_IMAGE_HEIGHT / still.height);
  return { width: Math.round(still.width * scale), height: Math.round(still.height * scale) };
}

/** One run per image; if the still is missing (null), a note pointing to the original file stands there. */
function toImageRuns(images: ImageRef[], stills: (Still | null)[], width: number): (ImageRun | TextRun)[] {
  return images.map((ref, index) => {
    const still = stills[index];
    if (!still)
      return new TextRun({
        text: `[Scan ${ref.diaryEntryFrame ? `S. ${ref.diaryEntryFrame.scanPageIndex + 1} ` : ""}nicht eingebettet, siehe Originaldatei]`,
        italics: true,
        color: "6B7A80",
      });
    return new ImageRun({
      type: "jpg",
      data: still.data,
      transformation: getImageSize(still, width),
      ...(ref.imageDescription ? { altText: { name: "Bild", title: "", description: ref.imageDescription } } : {}),
    });
  });
}

/** A context item: heading line without time mark, images, text with soft line breaks. */
function toContextParagraphs(context: SessionTranscriptContext, stills: (Still | null)[], width: number): Paragraph[] {
  const out = [
    new Paragraph({
      spacing: { before: 200 },
      children: [
        new TextRun({
          text: toTextWithoutTimeMarks(context.head),
          bold: true,
          color: SESSION_TRANSCRIPT_CONTEXT_COLOR,
        }),
        ...(context.details
          ? [
              new TextRun({
                text: formatContextDetailsForDocument(context.details),
                color: SESSION_TRANSCRIPT_PLAIN_TIME_COLOR,
              }),
            ]
          : []),
      ],
    }),
    ...toImageRuns(context.images, stills, width).map((imageRun) => new Paragraph({ children: [imageRun] })),
  ];
  if (context.body)
    out.push(
      new Paragraph({
        children: toTextWithoutTimeMarks(context.body)
          .split(/\r?\n/)
          .map((line, index) => new TextRun({ text: line, break: index > 0 ? 1 : undefined })),
      }),
    );
  return out;
}

/** Section “Kontext” before the first time mark; nothing without context. */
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
  ];
}

/** Note line in the header if there is context. */
export function formatContextHeaderLine(count: number | undefined): string {
  if (!count) return "";
  return `Kontext: ${count} ${count === 1 ? "Stück" : "Stücke"} ohne Zeitmarke, vor der Chronologie.`;
}

/** Section on how the time marks are to be read; nothing without a line, since there is no time mark then. */
function toTimeMarkGuideSection({ entries }: SessionTranscript, options: DocxOptions): Paragraph[] {
  if (!entries.length) return [];
  return [
    new Paragraph({ text: "So sind die Zeitmarken zu lesen", heading: HeadingLevel.HEADING_2 }),
    ...getTimeMarkGuide(options.isMontageVideoIncluded).map((text) => new Paragraph({ text })),
    new Paragraph({ text: "" }),
  ];
}

/** The whole document as bytes: title, header details, how the time marks are to be read, section “Kontext” (if present), then “Chronologie”. */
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
          new Paragraph({
            text: toTextWithoutTimeMarks(`${header.title} · ${day}.${month}.${year}`),
            heading: HeadingLevel.HEADING_1,
          }),
          ...meta.map(
            (text) =>
              new Paragraph({
                children: [
                  new TextRun({
                    text: toTextWithoutTimeMarks(text),
                    color: SESSION_TRANSCRIPT_PLAIN_TIME_COLOR,
                    size: 20,
                  }),
                ],
                alignment: AlignmentType.LEFT,
              }),
          ),
          new Paragraph({ text: "" }),
          ...toTimeMarkGuideSection(sessionTranscript, options),
          ...toContextSection(sessionTranscript, options, width),
          ...toChronologySection(sessionTranscript.entries, options, width),
        ],
      },
    ],
  });
  return Packer.toBuffer(document);
}
