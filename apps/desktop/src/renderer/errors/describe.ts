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
import { textFor } from "./texts.ts";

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
  parts: { title: string; hint: string | null; code: string }[];
}

/**
 * The error as one line for a short message (toast): what is wrong and, if there is one, what can be done.
 *
 * @param error Whatever a `catch` or a failed call delivers, as for `describeError`.
 */
export function errorLine(error: unknown, i18n: I18n): string {
  const { title, hint } = describeError(error, i18n);
  return hint ? `${title} ${hint}` : title;
}

/** Kinds for which the details help someone who gets the error reported. */
const WITH_DETAILS: ReadonlySet<ErrorKind> = new Set(["bug", "outside"]);

/** `error` is whatever a `catch`, a query or the router delivers; anything foreign counts as unexpected. */
export function describeError(error: unknown, i18n: I18n): ShownError {
  const e = toFeldspurError(error, "renderer");
  const withDetails = WITH_DETAILS.has(e.kind) || e.errors.some((x) => WITH_DETAILS.has(x.kind));
  return {
    ...texts(e, i18n),
    kind: e.kind,
    code: e.code,
    details: withDetails ? detailsOf(e) : null,
    parts: e.errors.map((x) => ({ ...texts(x, i18n), code: x.code })),
  };
}

function texts(e: FeldspurError, i18n: I18n): { title: string; hint: string | null } {
  const text = textFor(e.code, e.params);
  return { title: i18n._(text.title), hint: text.hint ? i18n._(text.hint) : null };
}

/**
 * Details for development, as text to copy. Deliberately not translated: whoever receives them searches the code with
 * them.
 */
function detailsOf(e: FeldspurError, withStack = true): string {
  const lines = [`code: ${e.code}`, `origin: ${e.origin}`];
  if (e.channel) lines.push(`channel: ${e.channel}`);
  if (Object.keys(e.params).length) lines.push(`params: ${JSON.stringify(e.params)}`);
  lines.push(`message: ${e.message}`);
  // A foreign error (`toFeldspurError`) is both the first link of the chain and the stack of the whole: once is enough.
  if (e.causeChain) lines.push(...causeLines({ ...e.causeChain, stack: unlessSame(e.causeChain.stack, e.stack) }, ""));
  if (withStack && e.stack) lines.push("", e.stack);
  // Individual errors all arise at the same place; their stack only says something for unexpected ones.
  for (const [i, part] of e.errors.entries()) {
    lines.push("", `--- Einzelfehler ${i + 1} von ${e.errors.length} ---`, detailsOf(part, part.kind === "bug"));
  }
  return lines.join("\n");
}

/**
 * Cause chain as indented lines: per link `cause: Name [code]: message`, below it its stack and the errors of an
 * `AggregateError`.
 */
function causeLines(c: CauseInfo, indent: string, label = "cause"): string[] {
  const lines = [`${indent}${label}: ${formatCauseLine(c)}`];
  if (c.stack) lines.push(...stackBelowMessage(c.stack).map((l) => `${indent}  ${l.trim()}`));
  for (const [i, x] of (c.errors ?? []).entries()) lines.push(...causeLines(x, `${indent}  `, `errors[${i}]`));
  if (c.cause) lines.push(...causeLines(c.cause, indent));
  return lines;
}

function unlessSame(a: string | undefined, b: string | undefined): string | undefined {
  return a === b ? undefined : a;
}

/** Only the lines with `at …`: the first line of a stack repeats name and message. */
function stackBelowMessage(stack: string): string[] {
  return stack.split("\n").filter((l) => /^\s+at /.test(l));
}
