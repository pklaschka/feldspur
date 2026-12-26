/**
 * The lines of the session transcript in the form of an f4 transcript, which f4 and MAXQDA (import “f4/f5-Transkript”)
 * read: “B1: Guten Morgen. (A-01, 10:40:56 Uhr) #00:00:10-0#”. Tried out in both programs on 24.12.2026, before the head
 * was repeated within a line and before the first time mark had a line of its own.
 *
 * What the two programs make of a line sets its form:
 * - A time mark at the end of a line says where the next line begins, so each line carries the mark of the one after it.
 * - MAXQDA counts everything behind a time mark to the next line, so the images of a line stand before it.
 * - f4 leaves images out and cuts off a time mark at the front of a line, so source and time stand between the last image
 *   and the time mark.
 * - f4 takes everything before an early colon as the speaker, and how early it has to stand is not known. So every line
 *   begins with a short head and a colon, and no time of day stands before it.
 * - f4 makes a paragraph of its own of every line break within a line and looks for a speaker there again. So after a line
 *   break the head stands once more wherever a colon follows: in the text, in the parenthesis or in the time mark. The
 *   rule for the whole document: a paragraph as f4 sees it has no colon, or it begins with a name we chose and a colon.
 *   A speaker of the session transcript typed at the front of such a line (a dialogue within one transcript line) is
 *   such a name, so that line stays as it is.
 * - Times of day in the text (“10:40:56”) are not taken for time marks as long as they stand without “#”.
 *
 * Context: `docx.ts` writes these lines into the Word file. Viewer, edit list and montage ID do not use them.
 */
import { toContextDetailsWithClockWord, toLineTextWithClockWord, toTextWithClockWord } from "./clock-word.ts";
import type { SessionTranscriptContext, SessionTranscriptEntry } from "./session-transcript.ts";

/** One line of a text with line breaks: for f4 a paragraph of its own. */
export interface F4TextLine {
  text: string;
  /** Whether the head and a colon stand before it once more, because f4 would look for a speaker in it otherwise. */
  isHeadRepeated: boolean;
}

/** The parts of a line, in their order; `docx.ts` gives each its look. */
export interface F4TranscriptLine {
  /** Speaker, or for other kinds of lines what it is about (“Foto F-001”); without colon. */
  head: string;
  /** What was said or happened, at least one line; the first follows the head and can be empty. */
  textLines: F4TextLine[];
  /**
   * “(A-01, 10:40:56 Uhr)”: source and time of day; empty at the end of the montage. Below images it is a paragraph of
   * its own for f4, so the head stands before it once more.
   */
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

/** Everything a program may read as the end of a line, not only “\n”: it would begin a new paragraph in f4. */
const LINE_BREAK_PATTERN = /\r\n|[\n\r\v\f\u0085\u2028\u2029]/;

/** The label at the front of a context item's text, which is its head: “Volltext: Drei Reihen …”. */
const CONTEXT_TEXT_LABEL_PATTERN = /^(Volltext|Kurzform|Bildbeschreibung): /;

/** The labels Feldspur writes at the beginning of a line below the first one, per kind of line. */
const LABEL_PATTERN: Partial<Record<SessionTranscriptEntry["kind"], RegExp>> = {
  photo: /^(?:Stapel aus \d+ Fotos, weitere|Bildbeschreibung): /,
  diary: /^Randnotiz: /,
};

/**
 * The heading line of a context item, “Kontext: Standplan”, and its details behind it, “ · notiert 13:05 Uhr”. The colon
 * replaces the “ · ” of `SessionTranscriptContext.head`: times in name and details would make all of it a speaker.
 */
export function toF4ContextHeading({ head, details }: Pick<SessionTranscriptContext, "head" | "details">) {
  return {
    head: "Kontext",
    name: toTextWithoutTimeMarks(toSingleLine(head.replace(/^Kontext · /, ""))),
    details: formatContextDetailsForDocument(details.split(LINE_BREAK_PATTERN).join(" ")),
  };
}

/** The text of a context item: its first line begins with a label or is only “nur Scan”; later lines repeat the label. */
export function toF4ContextText(body: string): { head: string; textLines: F4TextLine[] } {
  const head = CONTEXT_TEXT_LABEL_PATTERN.exec(body)?.[1] ?? "Kontext";
  return { head, textLines: toF4TextLines(body, head, { isTimeMarkAfterText: false }) };
}

/** A detail of the document's header on one line, “Forschende: Testperson Eins”; the name can be typed (“Treff 10:30”). */
export function formatF4HeaderLine(name: string, value: string) {
  return `${toF4Head(name, "Angabe")}: ${toTextWithoutTimeMarks(toSingleLine(value))}`;
}

/** The title of the document; one with a colon (“Markt 10:30”) gets a name in front, or f4 takes “Markt 10” for one. */
export function formatF4Title(title: string): string {
  const singleLineTitle = toTextWithoutTimeMarks(toSingleLine(title));
  return singleLineTitle.includes(":") ? `Einsatz: ${singleLineTitle}` : singleLineTitle;
}

/**
 * The speakers of a session transcript as they stand before the colon of their lines (`F4TranscriptLine.head`); lines
 * without a speaker add none.
 */
export function getF4SpeakerHeads(entries: readonly SessionTranscriptEntry[]): ReadonlySet<string> {
  return new Set(
    entries
      .filter((entry) => entry.kind === "line" && entry.speaker)
      .map((entry) => toF4Head(getHeadAndText(entry).head, HEAD_WITHOUT_SPEAKER)),
  );
}

/**
 * A line of the session transcript in the parts of an f4 transcript, without its time mark.
 *
 * @param speakerHeads The speakers of the whole session transcript (`getF4SpeakerHeads`): a transcript line can hold a
 *   dialogue, whose lines keep the speaker typed at their front.
 */
export function toF4TranscriptLine(entry: SessionTranscriptEntry, speakerHeads: ReadonlySet<string>): F4TranscriptLine {
  const { head, text } = getHeadAndText(entry);
  const referenceParts = [
    entry.kind === "line" ? entry.head : "",
    entry.diaryDeviceAndPersonName ?? "",
    toTextWithClockWord(entry.plainTimeString, "document"),
  ].filter(Boolean);
  const f4Head = toF4Head(head, HEAD_WITHOUT_SPEAKER);
  return {
    head: f4Head,
    textLines: toF4TextLines(text, f4Head, {
      labelPattern: LABEL_PATTERN[entry.kind],
      ...(entry.kind === "line" ? { speakerHeads } : {}),
      isTimeMarkAfterText: !entry.images.length,
    }),
    reference: referenceParts.length
      ? `(${toTextWithoutTimeMarks(toTextWithoutParentheses(toSingleLine(referenceParts.join(", "))))})`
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
    "Jede Zeitmarke steht am Ende einer Zeile und gilt für die nächste Zeile. Hat eine Zeile Bilder, steht die Zeitmarke unter dem letzten Bild. Die erste steht hinter „Beginn der Montage“.",
    "Uhrzeiten im Text und in den Klammern sind keine Zeitmarken. Die Uhrzeit in der Klammer endet auf „Uhr“ und nennt, wann am Feldtag ihre Zeile beginnt.",
    "f4 liest jeden Umbruch als neue Zeile. Deshalb steht der Name vom Anfang der Zeile, etwa „B1“ oder „Foto F-001“, nach einem Umbruch manchmal noch einmal.",
    "Import in MAXQDA als „f4/f5-Transkript“. In f4 mit „Text öffnen“ öffnen und das vorgeschlagene Format mit Rauten und Zehnteln bestätigen.",
  ];
}

/**
 * A name as it can stand before the colon: that colon is the only one up to there, since f4 ends the speaker at the
 * first. “Gast 10:40” becomes “Gast 10.40”.
 *
 * @param nameIfEmpty What stands there if nothing is left of the name.
 */
function toF4Head(name: string, nameIfEmpty: string) {
  return (
    toTextWithoutTimeMarks(toSingleLine(name))
      .replace(/[\s:]+$/, "")
      .replaceAll(":", ".") || nameIfEmpty
  );
}

/**
 * The text without the “#” around times: a time mark somebody typed or imported would otherwise count as one of the
 * document and lead somewhere else. The time itself stays.
 */
function toTextWithoutTimeMarks(text: string): string {
  return text.replace(
    TIME_MARK_PATTERN,
    (_timeMark, characterBefore: string, time: string, characterAfter: string) =>
      `${characterBefore && `${characterBefore} `}${time}${characterAfter && " "}`,
  );
}

function toSingleLine(text: string) {
  return text
    .split(LINE_BREAK_PATTERN)
    .map((textLine) => textLine.trim())
    .filter(Boolean)
    .join(" ");
}

/**
 * The lines of a text that follows “{head}: ”.
 *
 * @param labelPattern The labels Feldspur itself writes at the beginning of a line of this text (“Bildbeschreibung: ”):
 *   there f4 already finds a name.
 * @param speakerHeads The speakers of the session transcript as they stand before the colon. A line of a dialogue typed
 *   into one transcript line (“I: Wirklich?” within a line of B1) begins with one of them: f4 reads the right speaker
 *   there, and “B1: I: Wirklich?” would name the wrong one.
 * @param isTimeMarkAfterText Whether source, time and time mark follow in the last line. They hold colons, so that line
 *   needs a name even if its text has none.
 */
function toF4TextLines(
  text: string,
  head: string,
  {
    labelPattern,
    speakerHeads,
    isTimeMarkAfterText,
  }: { labelPattern?: RegExp; speakerHeads?: ReadonlySet<string>; isTimeMarkAfterText: boolean },
): F4TextLine[] {
  return toTextWithoutTimeMarks(text)
    .trimEnd()
    .split(LINE_BREAK_PATTERN)
    .map((textLine, index, { length: lineCount }) => {
      const hasColon = textLine.includes(":") || (isTimeMarkAfterText && index === lineCount - 1);
      // What f4 takes for the speaker of this line: the text before its first colon. Compared as typed: whether f4
      // reads “ I :” as the speaker “I” is not known.
      const nameBeforeColon = textLine.includes(":") ? textLine.split(":")[0]! : null;
      const hasName =
        index === 0 ||
        nameBeforeColon === head ||
        (nameBeforeColon !== null && speakerHeads?.has(nameBeforeColon) === true) ||
        labelPattern?.test(textLine) === true;
      return { text: textLine, isHeadRepeated: hasColon && !hasName };
    });
}

/** “10:42 (notiert)” becomes “10:42, notiert”, since it stands in parentheses itself. */
function toTextWithoutParentheses(text: string) {
  return text.replace(/\s*\(/g, ", ").replaceAll(")", "");
}

/** The details of a context item as the document writes them: “Uhr” behind the times, no time marks. */
function formatContextDetailsForDocument(details: string) {
  return toTextWithoutTimeMarks(toContextDetailsWithClockWord(details, "document"));
}

/** Head and text of a transcript line: the speaker stands at the front of `body`, the recording in `head`. */
function getHeadAndText(entry: SessionTranscriptEntry) {
  const { head, body, speaker, diaryDeviceAndPersonName } = entry;
  if (entry.kind === "line")
    return speaker
      ? { head: speaker, text: body.slice(`${speaker}: `.length) }
      : { head: HEAD_WITHOUT_SPEAKER, text: body };
  // Device and person are free text, possibly with a colon or a time, so they move behind the text.
  return {
    head: diaryDeviceAndPersonName ? head.replace(` (${diaryDeviceAndPersonName})`, () => "") : head,
    text: toLineTextWithClockWord(entry, "document"),
  };
}
