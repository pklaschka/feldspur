/**
 * A preview with very many lines for the state gallery: the session of the designs (`preview-fixture.ts`) with
 * thousands of made-up transcript lines put into one of its recordings. Made while the gallery runs, so the
 * repository holds no file of megabytes; everything but the added lines is the main process's real answer.
 */
import { toPlainTimeString } from "@feldspur/core/time";
import { formatHms } from "@feldspur/media/methods-table";
import type { SessionPreview } from "../../../shared/api/index.ts";

/** The place of an added line: how far behind the line before the gap it stands, and its number among the added ones. */
interface AddedLinePlace {
  addedIndex: number;
  offsetDurationMs: number;
}

/** What the added lines say, in turn; made up. The search finds “Stand” in two of every five. */
const MADE_UP_SENTENCES = [
  "Der Stand daneben ist heute leer geblieben.",
  "Wer entscheidet das denn?",
  "Um halb elf wird es voll, dann kommen alle auf einmal.",
  "Das war letztes Jahr noch kein Thema.",
  "Am neuen Stand ist mehr Platz für die Kisten.",
];
const MADE_UP_SPEAKERS = ["I: ", "B1: ", "B2: "];

/**
 * A preview with `addedLineCount` more transcript lines than `sessionPreview`, evenly spread between the two
 * neighbouring lines of a recording that lie furthest apart. Each added line has its place in the montage, its time
 * of day and its origin, like a real one. Runs in a browser (it reads the skeleton as a document).
 */
export function createManyLinesSessionPreview(sessionPreview: SessionPreview, addedLineCount: number): SessionPreview {
  const { sessionTranscriptEntryOrigins } = sessionPreview;
  const widestGap = findWidestGap(sessionPreview);
  const skeleton = document.createElement("template");
  skeleton.innerHTML = sessionPreview.bodyHtml;
  const getLine = (sessionTranscriptEntryIndex: number) =>
    skeleton.content.querySelector(`li.transcript-line[data-i="${sessionTranscriptEntryIndex}"]`);
  const lineBefore = widestGap && getLine(widestGap.beforeIndex);
  const lineAfter = widestGap && getLine(widestGap.afterIndex);
  const originBefore = widestGap && sessionTranscriptEntryOrigins[widestGap.beforeIndex];
  if (!widestGap || !lineBefore || !lineAfter || originBefore?.kind !== "line") return sessionPreview;

  const gapDurationMs = Number(lineAfter.getAttribute("data-m")) - Number(lineBefore.getAttribute("data-m"));
  const stepDurationMs = gapDurationMs / (addedLineCount + 1);
  const places = Array.from({ length: addedLineCount }, (_, addedIndex) => ({
    addedIndex,
    offsetDurationMs: Math.round(stepDurationMs * (addedIndex + 1)),
  }));
  lineBefore.after(...places.map((place) => createAddedLine(lineBefore, originBefore.plainDateTimeMs, place)));
  numberLines(skeleton.content);
  const addedOrigins = places.map(({ offsetDurationMs }) => ({
    ...originBefore,
    atMediaMs: originBefore.atMediaMs + offsetDurationMs,
    plainDateTimeMs: originBefore.plainDateTimeMs + offsetDurationMs,
  }));
  return {
    ...sessionPreview,
    contentKey: `${sessionPreview.contentKey}-with-${addedLineCount}-lines`,
    bodyHtml: skeleton.innerHTML,
    sessionTranscriptEntryOrigins: sessionTranscriptEntryOrigins.toSpliced(widestGap.afterIndex, 0, ...addedOrigins),
  };
}

/**
 * The two neighbouring transcript lines of one recording that lie furthest apart: the added lines go between them.
 *
 * @returns Their indices in `sessionTranscriptEntryOrigins`; `null` when no recording has two lines.
 */
function findWidestGap(sessionPreview: SessionPreview): { beforeIndex: number; afterIndex: number } | null {
  let widestGap: { beforeIndex: number; afterIndex: number; durationMs: number } | null = null;
  sessionPreview.sessionTranscriptEntryOrigins.forEach((origin, sessionTranscriptEntryIndex) => {
    const nextOrigin = sessionPreview.sessionTranscriptEntryOrigins[sessionTranscriptEntryIndex + 1];
    if (origin?.kind !== "line" || nextOrigin?.kind !== "line" || origin.id !== nextOrigin.id) return;
    const durationMs = nextOrigin.atMediaMs - origin.atMediaMs;
    if (!widestGap || durationMs > widestGap.durationMs)
      widestGap = { beforeIndex: sessionTranscriptEntryIndex, afterIndex: sessionTranscriptEntryIndex + 1, durationMs };
  });
  return widestGap;
}

/** An added line: the line before the gap once more, with the time, speaker and sentence of its own place. */
function createAddedLine(
  lineBefore: Element,
  startPlainDateTimeMs: number,
  { addedIndex, offsetDurationMs }: AddedLinePlace,
): Element {
  const montageMs = Number(lineBefore.getAttribute("data-m")) + offsetDurationMs;
  const plainTimeString = toPlainTimeString(startPlainDateTimeMs + offsetDurationMs);
  const videoTime = formatHms(montageMs);
  const addedLine = lineBefore.cloneNode(true) as Element;
  addedLine.setAttribute("data-m", String(montageMs));
  addedLine.querySelector(".line-time-button")?.setAttribute("aria-label", `Zu ${plainTimeString} springen`);
  setText(addedLine, ".line-plain-time", plainTimeString);
  setText(addedLine, ".line-video-time", videoTime);
  setText(addedLine, ".line-time-mark", `#${videoTime.padStart(8, "0")}-${Math.floor((montageMs % 1000) / 100)}#`);
  setText(addedLine, ".speaker", MADE_UP_SPEAKERS[addedIndex % MADE_UP_SPEAKERS.length]!);
  setText(addedLine, ".body", MADE_UP_SENTENCES[addedIndex % MADE_UP_SENTENCES.length]!);
  addedLine.querySelector(".source")?.remove();
  return addedLine;
}

/** Sets the text of the part of a line that `selector` finds. */
function setText(sessionTranscriptLine: Element, selector: string, text: string): void {
  const part = sessionTranscriptLine.querySelector(selector);
  if (part) part.textContent = text;
}

/** Numbers the lines in the order they stand in, as `sessionTranscriptEntryOrigins` counts them. */
function numberLines(skeleton: DocumentFragment): void {
  skeleton
    .querySelectorAll("li.transcript-line")
    .forEach((sessionTranscriptLine, sessionTranscriptEntryIndex) =>
      sessionTranscriptLine.setAttribute("data-i", String(sessionTranscriptEntryIndex)),
    );
}
