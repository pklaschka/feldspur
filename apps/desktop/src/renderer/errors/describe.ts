/**
 * Macht aus einem gefangenen Fehler, was die Oberfläche zeigt: den Text für Menschen in der Sprache der Oberfläche
 * und, getrennt davon, die Einzelheiten für die Entwicklung.
 */
import type { I18n } from "@lingui/core";
import { causeLine, toFeldspurError, type CauseInfo, type ErrorKind, type FeldspurError } from "@feldspur/core/errors";
import { textFor } from "./texts.ts";

/** Ein Fehler, fertig zum Anzeigen. */
export interface ShownError {
  /** Was los ist. */
  title: string;
  /** Was sich tun lässt; null, wenn der erste Satz genügt. */
  hint: string | null;
  kind: ErrorKind;
  code: string;
  /** Einzelheiten zum Weitergeben; null bei Fehlern, die ganz bei den Nutzenden liegen (Eingabe, belegt). */
  details: string | null;
  /** Bei einem Sammelfehler die Einzelfehler, je mit Titel und Hinweis; sonst leer. Ihre Einzelheiten stehen in `details`. */
  parts: { title: string; hint: string | null; code: string }[];
}

/** Arten, bei denen die Einzelheiten jemandem weiterhelfen, der den Fehler gemeldet bekommt. */
const WITH_DETAILS: ReadonlySet<ErrorKind> = new Set(["bug", "outside"]);

/** `error` ist, was ein `catch`, eine Abfrage oder der Router liefert; Fremdes gilt als unerwartet. */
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
 * Einzelheiten für die Entwicklung, als Text zum Kopieren. Absichtlich nicht übersetzt: Wer sie bekommt, sucht mit
 * ihnen im Code.
 */
function detailsOf(e: FeldspurError, withStack = true): string {
  const lines = [`code: ${e.code}`, `origin: ${e.origin}`];
  if (e.channel) lines.push(`channel: ${e.channel}`);
  if (Object.keys(e.params).length) lines.push(`params: ${JSON.stringify(e.params)}`);
  lines.push(`message: ${e.message}`);
  // Ein fremder Fehler (`toFeldspurError`) ist zugleich erstes Glied der Kette und Stapel des Ganzen: einmal genügt.
  if (e.causeChain) lines.push(...causeLines({ ...e.causeChain, stack: unlessSame(e.causeChain.stack, e.stack) }, ""));
  if (withStack && e.stack) lines.push("", e.stack);
  // Einzelfehler entstehen alle an derselben Stelle; ihr Stapel sagt nur bei Unerwartetem etwas.
  for (const [i, part] of e.errors.entries()) {
    lines.push("", `--- Einzelfehler ${i + 1} von ${e.errors.length} ---`, detailsOf(part, part.kind === "bug"));
  }
  return lines.join("\n");
}

/**
 * Ursachenkette als eingerückte Zeilen: je Glied `cause: Name [Kennung]: Nachricht`, darunter sein Stapel und die
 * Fehler eines `AggregateError`.
 */
function causeLines(c: CauseInfo, indent: string, label = "cause"): string[] {
  const lines = [`${indent}${label}: ${causeLine(c)}`];
  if (c.stack) lines.push(...stackBelowMessage(c.stack).map((l) => `${indent}  ${l.trim()}`));
  for (const [i, x] of (c.errors ?? []).entries()) lines.push(...causeLines(x, `${indent}  `, `errors[${i}]`));
  if (c.cause) lines.push(...causeLines(c.cause, indent));
  return lines;
}

function unlessSame(a: string | undefined, b: string | undefined): string | undefined {
  return a === b ? undefined : a;
}

/** Nur die Zeilen mit `at …`: Die erste Zeile eines Stapels wiederholt Name und Nachricht. */
function stackBelowMessage(stack: string): string[] {
  return stack.split("\n").filter((l) => /^\s+at /.test(l));
}
