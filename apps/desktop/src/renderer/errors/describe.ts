/**
 * Turns a caught error into what the UI shows: the text for humans in the UI language and, separately, the details for
 * development.
 */
import type { I18n } from "@lingui/core";
import {
  formatCauseLine,
  toFeldspurError,
  type CauseInfo,
  type ErrorKind,
  type FeldspurError,
} from "@feldspur/core/errors";
import { getErrorText } from "./texts.ts";

/** An error, ready to display. */
export interface ShownError {
  /** What is wrong. */
  title: string;
  /** What can be done; null if the first sentence is enough. */
  hint: string | null;
  kind: ErrorKind;
  code: string;
  /** Details to pass on; null for errors entirely on the user's side (input, busy). */
  details: string | null;
  /**
   * For an aggregate error, the individual errors, each with title and hint; otherwise empty. Their details are in
   * `details`.
   */
  individualErrors: { title: string; hint: string | null; code: string }[];
}

/**
 * The error as one line for a short message (toast): what is wrong and, if there is one, what can be done.
 *
 * @param error Whatever a `catch` or a failed call delivers, as for `getShownError`.
 */
export function formatErrorLine(error: unknown, i18n: I18n): string {
  const { title, hint } = getShownError(error, i18n);
  return hint ? `${title} ${hint}` : title;
}

/** Kinds for which the details help someone who gets the error reported. */
const WITH_DETAILS: ReadonlySet<ErrorKind> = new Set(["bug", "outside"]);

/** `error` is whatever a `catch`, a query or the router delivers; anything foreign counts as unexpected. */
export function getShownError(error: unknown, i18n: I18n): ShownError {
  const feldspurError = toFeldspurError(error, "renderer");
  const withDetails =
    WITH_DETAILS.has(feldspurError.kind) ||
    feldspurError.errors.some((collectedError) => WITH_DETAILS.has(collectedError.kind));
  return {
    ...getErrorTexts(feldspurError, i18n),
    kind: feldspurError.kind,
    code: feldspurError.code,
    details: withDetails ? formatDetails(feldspurError) : null,
    individualErrors: feldspurError.errors.map((collectedError) => ({
      ...getErrorTexts(collectedError, i18n),
      code: collectedError.code,
    })),
  };
}

function getErrorTexts(error: FeldspurError, i18n: I18n): { title: string; hint: string | null } {
  const text = getErrorText(error.code, error.errorParams);
  return { title: i18n._(text.title), hint: text.hint ? i18n._(text.hint) : null };
}

/**
 * Details for development, as text to copy. Deliberately not translated: whoever receives them searches the code with
 * them.
 */
function formatDetails(error: FeldspurError, withStack = true): string {
  const lines = [`code: ${error.code}`, `origin: ${error.origin}`];
  if (error.channel) lines.push(`channel: ${error.channel}`);
  if (Object.keys(error.errorParams).length) lines.push(`params: ${JSON.stringify(error.errorParams)}`);
  lines.push(`message: ${error.message}`);
  // A foreign error (`toFeldspurError`) is both the first link of the chain and the stack of the whole: once is enough.
  if (error.causeChain)
    lines.push(
      ...formatCauseLines({ ...error.causeChain, stack: dropIfSame(error.causeChain.stack, error.stack) }, ""),
    );
  if (withStack && error.stack) lines.push("", error.stack);
  // Individual errors all arise at the same place; their stack only says something for unexpected ones.
  for (const [partIndex, part] of error.errors.entries()) {
    lines.push(
      "",
      `--- Einzelfehler ${partIndex + 1} von ${error.errors.length} ---`,
      formatDetails(part, part.kind === "bug"),
    );
  }
  return lines.join("\n");
}

/**
 * Cause chain as indented lines: per link `cause: Name [code]: message`, below it its stack and the errors of an
 * `AggregateError`.
 */
function formatCauseLines(cause: CauseInfo, indent: string, label = "cause"): string[] {
  const lines = [`${indent}${label}: ${formatCauseLine(cause)}`];
  if (cause.stack)
    lines.push(...getStackBelowMessage(cause.stack).map((stackLine) => `${indent}  ${stackLine.trim()}`));
  for (const [errorIndex, collectedError] of (cause.errors ?? []).entries())
    lines.push(...formatCauseLines(collectedError, `${indent}  `, `errors[${errorIndex}]`));
  if (cause.cause) lines.push(...formatCauseLines(cause.cause, indent));
  return lines;
}

function dropIfSame(value: string | undefined, other: string | undefined): string | undefined {
  return value === other ? undefined : value;
}

/** Only the lines with `at …`: the first line of a stack repeats name and message. */
function getStackBelowMessage(stack: string): string[] {
  return stack.split("\n").filter((stackLine) => /^\s+at /.test(stackLine));
}
