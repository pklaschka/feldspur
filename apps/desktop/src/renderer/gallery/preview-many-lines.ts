/**
 * A preview with very many lines for the state gallery: the session of the designs (`previewFixture.ts`) with
 * thousands of made-up transcript lines put into one of its recordings. Made while the gallery runs, so the
 * repository holds no file of megabytes; everything but the added lines is the main process's real answer.
 */
import { toPlainTimeString } from "@feldspur/core/time";
import { formatHms } from "@feldspur/media/methods-table";
import type { SessionPreview } from "../../shared/api.ts";

/** What the added lines say, in turn; made up. The search finds “Stand” in two of every five. */
const MADE_UP_SENTENCES = [
  "Der Stand daneben ist heute leer geblieben.",
  "Wer entscheidet das denn?",
  "Um halb elf wird es voll, dann kommen alle auf einmal.",
  "Das war letztes Jahr noch kein Thema.",
  "Am neuen Stand ist mehr Platz für die Kisten.",
];
const MADE_UP_SPEAKERS = ["I: ", "B1: ", "B2: "];

/** Sets the text of the part of a line that `selector` finds. */
function setText(sessionTranscriptLine: Element, selector: string, text: string): void {
  const part = sessionTranscriptLine.querySelector(selector);
  if (part) part.textContent = text;
}

/**
 * The two neighbouring transcript lines of one recording that lie furthest apart: the added lines go between them.
 *
 * @returns Their indexes in `sessionTranscriptEntryOrigins`; `null` when no recording has two lines.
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

/**
 * A preview with `addedLineCount` more transcript lines than `sessionPreview`, evenly spread between the two
 * neighbouring lines of a recording that lie furthest apart. Each added line has its place in the montage, its time
 * of day and its origin, like a real one. Runs in a browser (it reads the skeleton as a document).
 */
// long-function: the steps of one rewrite of the skeleton in their order; splitting would pass six values around
export function createManyLinesSessionPreview(sessionPreview: SessionPreview, addedLineCount: number): SessionPreview {
  const widestGap = findWidestGap(sessionPreview);
  const skeleton = document.createElement("template");
  skeleton.innerHTML = sessionPreview.bodyHtml;
  const getLine = (sessionTranscriptEntryIndex: number) =>
    skeleton.content.querySelector(`li.transcript-line[data-i="${sessionTranscriptEntryIndex}"]`);
  const lineBefore = widestGap && getLine(widestGap.beforeIndex);
  const lineAfter = widestGap && getLine(widestGap.afterIndex);
  const originBefore = widestGap && sessionPreview.sessionTranscriptEntryOrigins[widestGap.beforeIndex];
  if (!widestGap || !lineBefore || !lineAfter || originBefore?.kind !== "line") return sessionPreview;

  const fromMontageMs = Number(lineBefore.getAttribute("data-m"));
  const stepDurationMs = (Number(lineAfter.getAttribute("data-m")) - fromMontageMs) / (addedLineCount + 1);
  const addedLines: Element[] = [];
  const addedOrigins: SessionPreview["sessionTranscriptEntryOrigins"] = [];
  for (let addedIndex = 0; addedIndex < addedLineCount; addedIndex++) {
    const offsetDurationMs = Math.round(stepDurationMs * (addedIndex + 1));
    const montageMs = fromMontageMs + offsetDurationMs;
    const plainDateTimeMs = originBefore.plainDateTimeMs + offsetDurationMs;
    const plainTimeString = toPlainTimeString(plainDateTimeMs);
    const addedLine = lineBefore.cloneNode(true) as Element;
    addedLine.setAttribute("data-m", String(montageMs));
    addedLine.querySelector(".line-time-button")?.setAttribute("aria-label", `Zu ${plainTimeString} springen`);
    setText(addedLine, ".line-plain-time", plainTimeString);
    setText(addedLine, ".line-video-time", formatHms(montageMs));
    setText(
      addedLine,
      ".line-time-mark",
      `#${formatHms(montageMs).padStart(8, "0")}-${Math.floor((montageMs % 1000) / 100)}#`,
    );
    setText(addedLine, ".speaker", MADE_UP_SPEAKERS[addedIndex % MADE_UP_SPEAKERS.length]!);
    setText(addedLine, ".body", MADE_UP_SENTENCES[addedIndex % MADE_UP_SENTENCES.length]!);
    addedLine.querySelector(".source")?.remove();
    addedLines.push(addedLine);
    addedOrigins.push({ ...originBefore, atMediaMs: originBefore.atMediaMs + offsetDurationMs, plainDateTimeMs });
  }
  lineBefore.after(...addedLines);
  // The lines are numbered in the order they stand in; the origins follow the same order.
  skeleton.content
    .querySelectorAll("li.transcript-line")
    .forEach((sessionTranscriptLine, sessionTranscriptEntryIndex) =>
      sessionTranscriptLine.setAttribute("data-i", String(sessionTranscriptEntryIndex)),
    );
  return {
    ...sessionPreview,
    contentKey: `${sessionPreview.contentKey}-with-${addedLineCount}-lines`,
    bodyHtml: skeleton.innerHTML,
    sessionTranscriptEntryOrigins: [
      ...sessionPreview.sessionTranscriptEntryOrigins.slice(0, widestGap.afterIndex),
      ...addedOrigins,
      ...sessionPreview.sessionTranscriptEntryOrigins.slice(widestGap.afterIndex),
    ],
  };
}
