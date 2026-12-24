/**
 * The lines of the session transcript in the form of an f4 transcript, which f4 and MAXQDA (import “f4/f5-Transkript”)
 * read: “B1: Guten Morgen. (A-01, 10:40:56 Uhr) #00:00:10-0#”. Tried out in both programs on 24.12.2026, before “Uhr”
 * stood behind the times and the images before the time mark.
 *
 * What the two programs make of a line sets its form:
 * - A time mark at the end of a line says where the next line begins, so each line carries the mark of the one after it.
 * - MAXQDA counts everything behind a time mark to the next line, so the images of a line stand before it.
 * - f4 leaves images out and cuts off a time mark at the front of a line, so source and time stand between the last image
 *   and the time mark.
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
  /** “(A-01, 10:40:56 Uhr)”: source and time of day; empty at the end of the montage. */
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

/** A time of day as Feldspur writes it, except the first of a span: “10:27–10:42” gets one “Uhr”, at its end. */
const PLAIN_TIME_PATTERN = /\d{2}:\d{2}(?::\d{2})?(?!–?\d|:)/g;

/** “Uhr” behind each time of day. Only for text Feldspur wrote itself: what people wrote stays as it is. */
const toTextWithClockWord = (text: string) => text.replace(PLAIN_TIME_PATTERN, "$& Uhr");

/**
 * Where Feldspur itself writes times of day into the text of a line, per kind. The text also holds what people wrote
 * (file names, notes, reasons), so each pattern names the words around the time.
 */
const PLAIN_TIMES_IN_TEXT_PATTERN: Partial<Record<SessionTranscriptEntry["kind"], RegExp>> = {
  // “10:41:00–10:55:00, Quellen: A-01”
  episode: /^\d{2}:\d{2}:\d{2}–\d{2}:\d{2}:\d{2}(?=, Quellen: )/,
  // “Prüfhinweis: laut um 10:41:09, 10:42:10”
  card: /Prüfhinweis: laut um [\d:, ]+$/,
  // “Zeit: Entschieden: Metadaten gelten (10:41:09).” and the same in “Geprüft: Lage passt (vorher Entschieden: …”
  photo: /Zeit: (?:Geprüft: Lage passt \(vorher )*Entschieden: [^(\n]*\(\d{2}:\d{2}:\d{2}(?=\)\.)/,
  start: /Zeit: (?:Geprüft: Lage passt \(vorher )*Entschieden: [^(\n]*\(\d{2}:\d{2}:\d{2}(?=\)\.)/,
};

/** The times at the end of a context item's details: “ · notiert 13:05 · erwähnt um 10:24, 10:30”. */
const PLAIN_TIMES_IN_CONTEXT_DETAILS_PATTERN =
  /(?: · notiert \d{2}:\d{2})?(?: · erwähnt um \d{2}:\d{2}(?:, \d{2}:\d{2})*)?$/;

/** The details of a context item as the document writes them: “Uhr” behind the times, no time marks. */
export const formatContextDetailsForDocument = (details: string) =>
  toTextWithoutTimeMarks(details.replace(PLAIN_TIMES_IN_CONTEXT_DETAILS_PATTERN, toTextWithClockWord));

/** Head and text of a transcript line: the speaker stands at the front of `body`, the recording in `head`. */
function getHeadAndText({ kind, head, body, speaker, diaryDeviceAndPersonName }: SessionTranscriptEntry) {
  if (kind === "line")
    return speaker
      ? { head: speaker, text: body.slice(`${speaker}: `.length) }
      : { head: HEAD_WITHOUT_SPEAKER, text: body };
  // Device and person are free text, possibly with a colon or a time, so they move behind the text.
  const plainTimesPattern = PLAIN_TIMES_IN_TEXT_PATTERN[kind];
  return {
    head: diaryDeviceAndPersonName ? head.replace(` (${diaryDeviceAndPersonName})`, () => "") : head,
    text: plainTimesPattern ? body.replace(plainTimesPattern, toTextWithClockWord) : body,
  };
}

/** A line of the session transcript in the parts of an f4 transcript, without its time mark. */
export function toF4TranscriptLine(entry: SessionTranscriptEntry): F4TranscriptLine {
  const { head, text } = getHeadAndText(entry);
  const referenceParts = [
    entry.kind === "line" ? entry.head : "",
    entry.diaryDeviceAndPersonName ?? "",
    toTextWithClockWord(entry.plainTimeString),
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
    "Jede Zeitmarke steht am Ende einer Zeile und gilt für die nächste Zeile. Hat eine Zeile Bilder, steht die Zeitmarke unter dem letzten Bild. Die erste steht hinter der Überschrift „Chronologie“.",
    "Uhrzeiten im Text und in den Klammern sind keine Zeitmarken. Die Uhrzeit in der Klammer endet auf „Uhr“ und nennt, wann am Feldtag ihre Zeile beginnt.",
    "Import in MAXQDA als „f4/f5-Transkript“. In f4 mit „Text öffnen“ öffnen und das vorgeschlagene Format mit Rauten und Zehnteln bestätigen.",
  ];
}
