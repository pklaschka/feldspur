/**
 * Macht aus einem gefangenen Fehler, was die Oberfläche zeigt: den Text für Menschen in der Sprache der Oberfläche
 * und, getrennt davon, die Einzelheiten für die Entwicklung.
 */
import type { I18n } from "@lingui/core";
import { toFeldspurError, type ErrorKind, type FeldspurError } from "@feldspur/core/errors";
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
}

/** Arten, bei denen die Einzelheiten jemandem weiterhelfen, der den Fehler gemeldet bekommt. */
const WITH_DETAILS: ReadonlySet<ErrorKind> = new Set(["bug", "outside"]);

/** `error` ist, was ein `catch`, eine Abfrage oder der Router liefert; Fremdes gilt als unerwartet. */
export function describeError(error: unknown, i18n: I18n): ShownError {
  const e = toFeldspurError(error, "renderer");
  const text = textFor(e.code, e.params);
  return {
    title: i18n._(text.title),
    hint: text.hint ? i18n._(text.hint) : null,
    kind: e.kind,
    code: e.code,
    details: WITH_DETAILS.has(e.kind) ? detailsOf(e) : null,
  };
}

/**
 * Einzelheiten für die Entwicklung, als Text zum Kopieren. Absichtlich nicht übersetzt: Wer sie bekommt, sucht mit
 * ihnen im Code.
 */
function detailsOf(e: FeldspurError): string {
  const lines = [`code: ${e.code}`, `origin: ${e.origin}`];
  if (e.channel) lines.push(`channel: ${e.channel}`);
  if (Object.keys(e.params).length) lines.push(`params: ${JSON.stringify(e.params)}`);
  lines.push(`message: ${e.message}`);
  if (e.causeText) lines.push(`cause: ${e.causeText}`);
  if (e.stack) lines.push("", e.stack);
  return lines.join("\n");
}
