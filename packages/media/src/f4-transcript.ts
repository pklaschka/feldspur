/**
 * The lines of the session transcript in the form of an f4 transcript, which f4 and MAXQDA (import “f4/f5-Transkript”)
 * read: “B1: Guten Morgen. (A-01, 10:40:56) #00:00:10-0#”. Tried out in both programs on 24.12.2026.
 *
 * What the two programs make of a line sets its form:
 * - A time mark at the end of a line says where the next line begins, so each line carries the mark of the one after it.
 * - f4 takes everything before the first colon as the speaker, so every line begins with a short head and a colon, and
 *   no time of day stands before it.
 * - Times of day in the text (“10:40:56”) are not taken for time marks as long as they stand without “#”.
 *
 * Context: `docx.ts` writes these lines into the Word file. Viewer, edit list and montage ID do not use them.
 */
import type { SessionTranscriptEntry } from "./session-transcript.ts";

/** The parts of a line, in their order; `docx.ts` gives each its look. */
export interface F4TranscriptLine {
  /** Speaker, or for other kinds of lines what it is about (“Foto F-001”); without colon. */
  head: string;
  /** What was said or happened; can be empty and can have several lines. */
  text: string;
  /** “(A-01, 10:40:56)”: source and time of day; empty at the end of the montage. */
  reference: string;
}

/** Head of a transcript line without a speaker: without it, f4 would look for the speaker in the text. */
const HEAD_WITHOUT_SPEAKER = "Mitschrift";

/**
 * A time between “#”, in any of the notations f4 and MAXQDA know, with the letters or digits directly around it. All
 * “#” in a row go with it: of “##00:00:10-0##” a time mark would be left otherwise.
 */
const TIME_MARK_PATTERN =
  /([\p{L}\p{N}]?)#+[ \t]*(\d{1,2}(?:[:.]\d{2}){1,3}(?:[-.,]\d+)?)[ \t]*#+(?=([\p{L}\p{N}]?))/gu;

/**
 * The text without the “#” around times: a time mark somebody typed or imported would otherwise count as one of the
 * document and lead somewhere else. The time itself stays.
 */
export function toTextWithoutTimeMarks(text: string): string {
  return text.replace(
    TIME_MARK_PATTERN,
    (_timeMark, characterBefore: string, time: string, characterAfter: string) =>
      `${characterBefore && `${characterBefore} `}${time}${characterAfter && " "}`,
  );
}

/** “10:42 (notiert)” becomes “10:42, notiert”, since it stands in parentheses itself. */
const toTextWithoutParentheses = (text: string) => text.replace(/\s*\(/g, ", ").replaceAll(")", "");

/** Head and text of a transcript line: the speaker stands at the front of `body`, the recording in `head`. */
function getHeadAndText({ kind, head, body, speaker, diaryDeviceAndPersonName }: SessionTranscriptEntry) {
  if (kind === "line")
    return speaker
      ? { head: speaker, text: body.slice(`${speaker}: `.length) }
      : { head: HEAD_WITHOUT_SPEAKER, text: body };
  // Device and person are free text, possibly with a colon or a time, so they move behind the text.
  return {
    head: diaryDeviceAndPersonName ? head.replace(` (${diaryDeviceAndPersonName})`, () => "") : head,
    text: body,
  };
}

/** A line of the session transcript in the parts of an f4 transcript, without its time mark. */
export function toF4TranscriptLine(entry: SessionTranscriptEntry): F4TranscriptLine {
  const { head, text } = getHeadAndText(entry);
  const referenceParts = [
    entry.kind === "line" ? entry.head : "",
    entry.diaryDeviceAndPersonName ?? "",
    entry.plainTimeString,
  ].filter(Boolean);
  return {
    // The colon after the head is the only one up to there.
    head: toTextWithoutTimeMarks(head).replaceAll(":", "."),
    text: toTextWithoutTimeMarks(text).trimEnd(),
    reference: referenceParts.length
      ? `(${toTextWithoutTimeMarks(toTextWithoutParentheses(referenceParts.join(", ")))})`
      : "",
  };
}

/**
 * How the time marks of the document are to be read, paragraph by paragraph: it explains itself to whoever has only the
 * .docx and does not know Feldspur. No paragraph holds a colon, because f4 takes the text before the first colon of a
 * paragraph for a speaker; so the form is described in words and not shown as “#hh:mm:ss-z#”. A time mark with digits
 * would count as one of the document.
 *
 * @param isMontageVideoIncluded Whether the montage video lies in the same folder.
 */
export function getTimeMarkGuide(isMontageVideoIncluded: boolean): string[] {
  return [
    `Eine Zeitmarke steht zwischen zwei Rauten und nennt Stunden, Minuten, Sekunden und nach dem Bindestrich Zehntelsekunden. Sie zeigt auf eine Stelle im Video (oben „Mediendatei“), gezählt ab dessen Anfang.${isMontageVideoIncluded ? "" : " Das Video liegt dieser Ausgabe nicht bei."}`,
    "Jede Zeitmarke steht am Ende einer Zeile und gilt für die nächste Zeile. Die erste steht hinter der Überschrift „Chronologie“.",
    "Uhrzeiten im Text und in den Klammern sind keine Zeitmarken. Die Uhrzeit in der Klammer nennt, wann am Feldtag ihre Zeile beginnt.",
    "Import in MAXQDA als „f4/f5-Transkript“. In f4 mit „Text öffnen“ öffnen und das vorgeschlagene Format mit Rauten und Zehnteln bestätigen.",
  ];
}
