/**
 * The mask of the normalized field (`PlainTimeInput.tsx`) as pure functions: what stands in the field after a
 * keystroke, where the caret belongs, what a finished entry means and how the arrow keys step. The value is always text
 * (“hh:mm” or “hh:mm:ss”), never a number; what the time means on the timeline is decided by whoever uses the field.
 */

/** Options of the normalized mask. */
export interface PlainTimeStringOptions {
  /** Seconds allowed (“hh:mm:ss”). */
  seconds?: boolean;
}

/** What people type between hours and minutes: colon, dot, comma, “h” or a space. */
const SEPARATOR = /[:.,h ]/;

/**
 * A complete time of day: hours, then minutes and seconds with two digits each, as the main process reads it
 * (`parsePlainTimeString`). What `PlainTimeInput` reports while a part is still being typed (“10:2”, “10:”, “10:20:4”)
 * does not match, so nothing follows from half a time, and nothing is handed on that the main process would refuse.
 */
const COMPLETE_PLAIN_TIME_STRING_PATTERN = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/;

/**
 * Length of a completely typed time in characters: 5 for “hh:mm”, 8 for “hh:mm:ss”.
 *
 * @param options Whether the field takes seconds.
 */
export function getPlainTimeStringLength(options: PlainTimeStringOptions = {}) {
  return options.seconds ? 8 : 5;
}

/**
 * The mask while typing: only digits, the colon comes by itself (“1030” shows “10:30”). A first digit above 2 is the
 * hour (“9” shows “09”), and so is a single digit before a typed colon. If a time is corrected in the middle, the colon
 * stays and the caret keeps its place: “15:00” with the 5 deleted is “1:00” (not “10:0”), and typing 6 then gives
 * “16:00”. A digit typed into a full part overwrites the following one.
 *
 * @param input What stands in the field after the keystroke, before the mask (the `value` of the input's change event).
 * @param caret Index in `input` before which the caret stands after the keystroke (the input's `selectionStart`).
 *   Left out, the caret is at the end, as when typing a time from left to right.
 * @param options Whether the field takes seconds.
 * @returns `value`: the text the field shows now. `caret`: index in `value` before which the caret belongs, so the
 *   caller can put it there (`setSelectionRange`) instead of letting it jump to the end.
 */
export function maskPlainTimeString(
  input: string,
  caret = input.length,
  options: PlainTimeStringOptions = {},
): { value: string; caret: number } {
  const parts = options.seconds ? 3 : 2;
  const atEnd = caret >= input.length;
  if (SEPARATOR.test(input) && !atEnd) return maskInside(input, caret, parts);
  let digits = input.replace(/\D/g, "");
  const before = input.slice(0, caret).replace(/\D/g, "").length;
  let paddedCount = 0;
  if (/^\d[:.,h ]/.test(input) || /^[3-9]/.test(digits)) {
    digits = `0${digits}`;
    paddedCount = 1;
  }
  digits = digits.slice(0, 2 * parts);
  let plainTimeString = (digits.match(/\d{1,2}/g) ?? []).join(":");
  // A typed separator after a full part stays, so one sees “10:” before the minutes come.
  const partFull = digits.length > 0 && digits.length % 2 === 0 && digits.length < 2 * parts;
  if (partFull && SEPARATOR.test(input.at(-1) ?? "")) plainTimeString += ":";
  const digitsBeforeCaret = Math.min(before + paddedCount, digits.length);
  const caretIndex = atEnd
    ? plainTimeString.length
    : digitsBeforeCaret > 0
      ? digitsBeforeCaret + Math.floor((digitsBeforeCaret - 1) / 2)
      : 0;
  return { value: plainTimeString, caret: caretIndex };
}

/**
 * Checks and completes a finished entry: “10” becomes “10:00”, “930” becomes “09:30”, “10:5” becomes “10:05”; with
 * seconds also “103045” becomes “10:30:45”. Empty stays empty; a time that does not exist (25:00, 10:75) gives `null`.
 *
 * @param input The entry as it stands in the field when it is left, with or without separators.
 * @param options Whether seconds are allowed; without it an entry with seconds is no time.
 * @returns The time as “hh:mm” or “hh:mm:ss” (with seconds only when they were typed), "" for an empty entry, `null`
 *   for an entry that is no time.
 */
export function normalizePlainTimeString(input: string, options: PlainTimeStringOptions = {}): string | null {
  const text = input.trim();
  if (!text) return "";
  const match =
    /^(\d{1,2})(?:[:.,h ](\d{1,2})?(?:[:.,h ](\d{1,2})?)?)?$/.exec(text) ??
    /^(\d{1,2})(\d{2})(\d{2})?$/.exec(text.replace(/\D/g, ""));
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2] ?? 0);
  const seconds = match[3] === undefined ? null : Number(match[3]);
  if (hours > 23 || minutes > 59 || (seconds !== null && seconds > 59)) return null;
  if (seconds !== null && !options.seconds) return null;
  const padTwoDigits = (value: number) => String(value).padStart(2, "0");
  return `${padTwoDigits(hours)}:${padTwoDigits(minutes)}${seconds === null ? "" : `:${padTwoDigits(seconds)}`}`;
}

/**
 * Whether a typed time of day is written out completely, so that it can be handed on. Whether the time exists (25:00
 * does not) is not checked here, see `parseCompletePlainTimeString`.
 */
export function isCompletePlainTimeString(plainTimeString: string): boolean {
  return COMPLETE_PLAIN_TIME_STRING_PATTERN.test(plainTimeString.trim());
}

/**
 * The time of day a typed text names, as the main process reads it.
 *
 * @param plainTimeString “10:15” or “10:15:30”, as `PlainTimeInput` reports a complete time.
 * @returns `null` for a text that is no complete time of day (half typed, or past 23:59:59).
 */
export function parseCompletePlainTimeString(plainTimeString: string): Temporal.PlainTimeLike | null {
  const match = COMPLETE_PLAIN_TIME_STRING_PATTERN.exec(plainTimeString.trim());
  if (!match) return null;
  const [hour, minute, second] = [Number(match[1]), Number(match[2]), Number(match[3] ?? 0)];
  return hour > 23 || minute > 59 || second > 59 ? null : { hour, minute, second };
}

/**
 * Moves a time by minutes, across midnight; seconds stay. An entry that is no time stays as it is.
 *
 * @param value The entry in the field; it need not be complete (“930” counts as 09:30).
 * @param minutes By how many minutes to move; negative goes back.
 * @param options Whether the field takes seconds.
 * @returns The moved time as “hh:mm” or “hh:mm:ss”, or `value` unchanged when it is no time or empty.
 */
export function stepPlainTimeString(value: string, minutes: number, options: PlainTimeStringOptions = {}): string {
  const normalized = normalizePlainTimeString(value, options);
  if (!normalized) return value;
  const total =
    (((Number(normalized.slice(0, 2)) * 60 + Number(normalized.slice(3, 5)) + minutes) % 1440) + 1440) % 1440;
  const padTwoDigits = (value: number) => String(value).padStart(2, "0");
  return `${padTwoDigits(Math.floor(total / 60))}:${padTwoDigits(total % 60)}${normalized.slice(5)}`;
}

/**
 * A correction in the middle of the field: every part is treated on its own, the colons stay where they are.
 *
 * @param input What stands in the field after the keystroke, before the mask; it holds at least one separator.
 * @param caret Index in `input` before which the caret stands after the keystroke.
 * @param parts How many parts the field has: 2 for “hh:mm”, 3 for “hh:mm:ss”.
 * @returns `value`: the masked text. `caret`: index in `value` before which the caret belongs.
 */
function maskInside(input: string, caret: number, parts: number): { value: string; caret: number } {
  const typedParts: { text: string; from: number }[] = [];
  let from = 0;
  for (let charIndex = 0; charIndex <= input.length; charIndex++) {
    if (charIndex < input.length && !SEPARATOR.test(input[charIndex]!)) continue;
    // More separators than parts: the rest belongs to the last part.
    if (typedParts.length === parts - 1 && charIndex < input.length) continue;
    typedParts.push({ text: input.slice(from, charIndex), from });
    from = charIndex + 1;
  }
  const fitted = typedParts.map((typedPart) => fitPart(typedPart.text, typedPart.from, caret));
  let at = 0;
  for (const [index, part] of fitted.entries()) {
    if (caret <= part.to || index === fitted.length - 1) {
      at += Math.max(0, Math.min(part.mark, part.digits.length));
      break;
    }
    at += part.digits.length + 1;
  }
  return { value: fitted.map((part) => part.digits).join(":"), caret: at };
}

/**
 * One part of a time (hours, minutes or seconds) while a correction is made in the middle of the field: brings it
 * down to at most two digits and tells where the caret stands inside it.
 *
 * @param part The text between two separators as it stands in the field, such as “156” after a 6 was typed into “15”.
 * @param from Index in the whole input at which `part` begins.
 * @param caret Index in the whole input before which the caret stands (as `selectionStart`), also when it is outside
 *   this part.
 * @returns `digits`: the part's digits, two at most. `mark`: how many of them stand before the caret, or -1 when the
 *   caret is not in this part. `to`: index in the whole input at which the part ends (where its separator stands).
 */
function fitPart(part: string, from: number, caret: number): { digits: string; mark: number; to: number } {
  let digits = "";
  let caretInDigits = -1;
  for (let charIndex = 0; charIndex < part.length; charIndex++) {
    if (from + charIndex === caret) caretInDigits = digits.length;
    if (/\d/.test(part[charIndex]!)) digits += part[charIndex];
  }
  if (from + part.length === caret) caretInDigits = digits.length;
  // Too long: the digit behind the caret is dropped (overwrite), otherwise the last one.
  if (digits.length > 2) {
    digits =
      caretInDigits >= 0 && caretInDigits < digits.length
        ? digits.slice(0, caretInDigits) + digits.slice(caretInDigits + 1)
        : digits.slice(0, 2);
  }
  return { digits: digits.slice(0, 2), mark: caretInDigits, to: from + part.length };
}
