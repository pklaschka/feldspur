/**
 * “Uhr” behind the times of day Feldspur writes. The texts of the session transcript carry none: the montage video, the
 * montage ID and the edit list are made from the same texts and stay as they are. So the word is added where a text is
 * shown: in the Word file (`f4-transcript.ts`) and in the viewer (`viewer/`: room “Vorschau” and exported HTML file).
 *
 * Durations, positions in the video and what people wrote get none.
 */
import type { SessionTranscriptEntry } from "./session-transcript-model.shared.ts";

/** The word on the screen: behind a space that does not break, so that it never stands alone on the next line. */
export const CLOCK_WORD_ON_SCREEN = "\u00a0Uhr";

/** Where a text is shown, with the word as it is written there and the times of day that get it. */
const CLOCK_WORD_PLACES = {
  /** The Word file: every time, except the first of a span: “10:27–10:42” gets one “Uhr”, at its end. */
  document: { clockWord: " Uhr", plainTimePattern: /\d{2}:\d{2}(?::\d{2})?(?!–?\d|:)/g },
  /** The viewer: a list gets one as well, “10:24, 10:30 Uhr”. */
  screen: { clockWord: CLOCK_WORD_ON_SCREEN, plainTimePattern: /\d{2}:\d{2}(?::\d{2})?(?!–?\d|:|, \d{2}:\d{2})/g },
} as const satisfies Record<string, { clockWord: string; plainTimePattern: RegExp }>;
type ClockWordPlace = keyof typeof CLOCK_WORD_PLACES;

/**
 * Where Feldspur itself writes times of day into the text of a line, per kind of line. The text also holds what people wrote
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

/** “Uhr” behind the times of day. Only for text Feldspur wrote itself: what people wrote stays as it is. */
export function toTextWithClockWord(text: string, place: ClockWordPlace): string {
  const { clockWord, plainTimePattern } = CLOCK_WORD_PLACES[place];
  return text.replace(plainTimePattern, `$&${clockWord}`);
}

/** The text of a line with “Uhr” behind the times of day that Feldspur wrote into it. */
export function toLineTextWithClockWord(
  { kind: sessionTranscriptKind, body }: Pick<SessionTranscriptEntry, "kind" | "body">,
  place: ClockWordPlace,
): string {
  const plainTimesPattern = PLAIN_TIMES_IN_TEXT_PATTERN[sessionTranscriptKind];
  return plainTimesPattern
    ? body.replace(plainTimesPattern, (plainTimesText) => toTextWithClockWord(plainTimesText, place))
    : body;
}

/** The details of a context item (`SessionTranscriptContext.details`) with “Uhr” behind the times of day at its end. */
export function toContextDetailsWithClockWord(details: string, place: ClockWordPlace): string {
  return details.replace(PLAIN_TIMES_IN_CONTEXT_DETAILS_PATTERN, (plainTimesText) =>
    toTextWithClockWord(plainTimesText, place),
  );
}
