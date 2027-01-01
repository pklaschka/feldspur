/**
 * Session transcript as .docx for f4 and MAXQDA: an f4 transcript (`f4-transcript.ts`) with time marks of the format
 * #hh:mm:ss-z#, each line a paragraph of its own together with its images.
 *
 * Context: export of a session. `export-writers.ts` calls
 * `createSessionTranscriptDocx`. Content and order are already fixed (`SessionTranscript` from
 * `packages/media/src/session-transcript/session-transcript.ts`); only the Word file is made from it here. The viewer shows the same lines
 * (`packages/media/src/viewer/html.ts`).
 */
import { AlignmentType, Document, HeadingLevel, ImageRun, Packer, Paragraph, TextRun } from "docx";
import {
  formatF4HeaderLine,
  formatF4Title,
  getF4SpeakerHeads,
  getTimeMarkGuide,
  toF4ContextHeading,
  toF4ContextText,
  toF4TranscriptLine,
  type F4TextLine,
} from "./f4-transcript.ts";
import { getSessionProperty } from "../export-identity.ts";
import type { Still } from "../../montage/index.ts";
import {
  formatTimeMark,
  type ImageRef,
  type SessionTranscript,
  type SessionTranscriptContext,
  type SessionTranscriptEntry,
} from "../../session-transcript/index.shared.ts";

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
 * Heading colors per kind of entry (hex without #). The preview in the app uses the same values for the light theme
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
 * Color of a context item's heading line (like episodes: ink, neutral). Preview: --session-transcript-context-color.
 */
export const SESSION_TRANSCRIPT_CONTEXT_COLOR = "1D2B33";
/** Color of source and time of day behind the text, of a head that stands there once more, and of the heading lines. */
export const SESSION_TRANSCRIPT_PLAIN_TIME_COLOR = "5F6B73";

/** Greatest height of an image in px: with a line of text above and below it still fits on a page (A4, 930 px). */
const MAX_IMAGE_HEIGHT = 800;

/**
 * The whole document as bytes: title, header details, how the time marks are to be read, section “Kontext” (if
 * present), then “Chronologie”.
 */
export async function createSessionTranscriptDocx(
  sessionTranscript: SessionTranscript,
  options: DocxOptions,
): Promise<Buffer> {
  const header = sessionTranscript.header;
  const [year, month, day] = header.date.split("-");
  const headerDetails: [string, string][] = [
    ["Feldtag", `${day}.${month}.${year}${header.place ? `, ${header.place}` : ""}`],
    ["Forschende", header.researchers.join(", ")],
    ["Referenzuhr", header.reference ?? ""],
    ["Mediendatei", `${options.mediaFileName} (Montage-ID ${header.montageId}, ${header.montageModeLabel})`],
    ["Quellen", header.sources.join(", ")],
    ...Object.entries(header.extra),
    ...(header.dataset ?? []),
    ["Kontext", formatContextCount(header.contextCount)],
  ];
  const width = options.imageWidth ?? 420;
  const document = new Document({
    creator: "Feldspur",
    title: `${header.title} ${header.date}`,
    customProperties: [getSessionProperty(sessionTranscript.timelineInput.session.id)],
    styles: { default: { document: { run: { font: "Calibri", size: 22 } } } },
    sections: [
      {
        children: [
          new Paragraph({
            text: formatF4Title(`${header.title} · ${day}.${month}.${year}`),
            heading: HeadingLevel.HEADING_1,
          }),
          ...headerDetails
            .filter(([, value]) => value.trim())
            .map(
              ([name, value]) =>
                new Paragraph({
                  children: [
                    new TextRun({
                      text: formatF4HeaderLine(name, value),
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

/**
 * Section “Chronologie”: heading, the beginning of the montage, then its lines, each with the time mark of the next.
 */
function toChronologySection(entries: SessionTranscriptEntry[], options: DocxOptions, width: number): Paragraph[] {
  const speakerHeads = getF4SpeakerHeads(entries);
  return [
    new Paragraph({ text: "Chronologie", heading: HeadingLevel.HEADING_2 }),
    ...entries.slice(0, 1).map(toMontageStartParagraph),
    ...entries.map((entry, index) =>
      toEntryParagraph(entry, entries[index + 1], options.stills.get(entry) ?? [], width, speakerHeads),
    ),
  ];
}

/**
 * One line of the chronology as one paragraph: head, text, its images, then source with time of day and the time mark.
 * MAXQDA counts what stands behind the time mark to the next line, so the images stand before it. Source and time
 * stand below them, behind the head once more: f4 leaves the images out and reads that line as a paragraph of its own,
 * where a time mark at the front would be cut off and “(10” would be the speaker.
 *
 * @param nextEntry The line after it, whose time mark ends the paragraph; undefined for the last one.
 * @param speakerHeads The speakers of the whole session transcript, see `toF4TranscriptLine`.
 */
function toEntryParagraph(
  entry: SessionTranscriptEntry,
  nextEntry: SessionTranscriptEntry | undefined,
  stills: (Still | null)[],
  width: number,
  speakerHeads: ReadonlySet<string>,
): Paragraph {
  const { head, textLines, reference } = toF4TranscriptLine(entry, speakerHeads);
  const imageRuns = toImageRuns(entry.images, stills, width);
  const isTextEmpty = !textLines.at(-1)?.text;
  const runs = [
    new TextRun({ text: `${head}: `, bold: entry.kind !== "line", color: SESSION_TRANSCRIPT_KIND_COLOR[entry.kind] }),
    ...toTextLineRuns(textLines, head, { italics: entry.kind === "card" }),
    ...imageRuns.flatMap((imageRun) => [new TextRun({ break: 1 }), imageRun]),
    ...(reference && imageRuns.length ? [toRepeatedHeadRun(head)] : []),
    ...(reference
      ? [
          new TextRun({
            text: imageRuns.length || isTextEmpty ? reference : ` ${reference}`,
            color: SESSION_TRANSCRIPT_PLAIN_TIME_COLOR,
          }),
        ]
      : []),
    ...toTimeMarkRuns(nextEntry),
  ];
  return new Paragraph({ children: runs, spacing: { before: entry.kind === "episode" ? 240 : 60 } });
}

/** The time mark at the end of a paragraph: where in the video the line after it begins. Nothing if none follows. */
function toTimeMarkRuns(nextEntry: SessionTranscriptEntry | undefined): TextRun[] {
  return nextEntry ? [new TextRun({ text: ` ${formatTimeMark(nextEntry.montageMs)}` })] : [];
}

/** The head of a line once more after a line break, for f4 (`f4-transcript.ts`); grey, as it says nothing new. */
function toRepeatedHeadRun(head: string): TextRun {
  return new TextRun({ text: `${head}: `, break: 1, color: SESSION_TRANSCRIPT_PLAIN_TIME_COLOR });
}

/**
 * The lines of a text, with line breaks within the same paragraph: raw in <w:t> Word and MAXQDA read them as spaces,
 * and in MAXQDA a paragraph of its own would be a line without a time mark.
 */
function toTextLineRuns(textLines: F4TextLine[], head: string, look: { italics?: boolean } = {}): TextRun[] {
  return textLines.flatMap(({ text, isHeadRepeated }, index) =>
    isHeadRepeated
      ? [toRepeatedHeadRun(head), new TextRun({ ...look, text })]
      : [new TextRun({ ...look, text, break: index > 0 ? 1 : undefined })],
  );
}

/**
 * The line before the first one, built like the last (“Ende: Ende der Montage”): its time mark says where the first
 * line begins. Behind the heading, f4 would take “Chronologie #00” for a speaker.
 */
function toMontageStartParagraph(firstEntry: SessionTranscriptEntry): Paragraph {
  return new Paragraph({
    children: [
      new TextRun({ text: "Beginn: ", bold: true }),
      new TextRun({ text: "Beginn der Montage" }),
      ...toTimeMarkRuns(firstEntry),
    ],
    spacing: { before: 60 },
  });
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
      data: still.jpegData,
      transformation: getImageSize(still, width),
      ...(ref.imageDescription ? { altText: { name: "Bild", title: "", description: ref.imageDescription } } : {}),
    });
  });
}

/** Size of a still in the document: at most `width` wide and `MAX_IMAGE_HEIGHT` high, never enlarged. */
function getImageSize(still: Still, width: number): { width: number; height: number } {
  const scale = Math.min(1, width / still.width, MAX_IMAGE_HEIGHT / still.height);
  return { width: Math.round(still.width * scale), height: Math.round(still.height * scale) };
}

/** Section “Kontext” before the chronology; nothing without context. */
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

/** A context item: heading line without time mark, images, text with soft line breaks. */
function toContextParagraphs(context: SessionTranscriptContext, stills: (Still | null)[], width: number): Paragraph[] {
  const heading = toF4ContextHeading(context);
  const out = [
    new Paragraph({
      spacing: { before: 200 },
      children: [
        new TextRun({ text: `${heading.head}: ${heading.name}`, bold: true, color: SESSION_TRANSCRIPT_CONTEXT_COLOR }),
        ...(heading.details
          ? [new TextRun({ text: heading.details, color: SESSION_TRANSCRIPT_PLAIN_TIME_COLOR })]
          : []),
      ],
    }),
    ...toImageRuns(context.images, stills, width).map((imageRun) => new Paragraph({ children: [imageRun] })),
  ];
  if (context.body) {
    const { head, textLines } = toF4ContextText(context.body);
    out.push(new Paragraph({ children: toTextLineRuns(textLines, head) }));
  }
  return out;
}

/** What the header says about the context; empty if there is none. */
function formatContextCount(count: number | undefined): string {
  if (!count) return "";
  return `${count} ${count === 1 ? "Stück" : "Stücke"} ohne Zeitmarke, vor der Chronologie.`;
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
