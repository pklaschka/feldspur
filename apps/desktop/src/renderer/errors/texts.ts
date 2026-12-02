/**
 * Was Menschen an der App zu einem Fehler lesen: je Kennung ein Satz, was los ist (`title`), und bei Bedarf einer,
 * was sich tun lässt (`hint`). Die Kennungen kommen aus den Anmeldungen der Module (`defineErrors`,
 * `packages/core/src/errors.ts`); die Liste aller steht in `apps/desktop/src/shared/error-codes.ts`.
 *
 * Fehlt hier eine Kennung oder nennt ein Text einen Wert, den der Fehler nicht hat, übersetzt die Oberfläche nicht.
 * Dass keine Anmeldung in der Liste fehlt, prüft `apps/desktop/test/error-texts.test.ts`.
 *
 * Die Texte stehen nach Herkunft geteilt in `texts/`. Regeln für die Wortwahl: `README.md` daneben.
 */
import { msg } from "@lingui/core/macro";
import { UNEXPECTED } from "@feldspur/core/errors";
import type { AllErrors } from "../../shared/error-codes.ts";
import { CORE_TEXTS } from "./texts/core.ts";
import { MAIN_TEXTS } from "./texts/main.ts";
import { MEDIA_TEXTS } from "./texts/media.ts";
import type { ErrorText, ErrorTexts } from "./types.ts";

/** Für alles Unerwartete und für Kennungen, die diese Fassung der Oberfläche nicht kennt. */
const UNEXPECTED_TEXT: ErrorText = {
  title: msg`Das hat nicht geklappt, und Feldspur hat nicht damit gerechnet.`,
  hint: msg`Versuch es noch einmal. Passiert es wieder, hilft uns ein Hinweis mit den Einzelheiten unten.`,
};

const TEXTS: ErrorTexts<AllErrors> = { ...CORE_TEXTS, ...MEDIA_TEXTS, ...MAIN_TEXTS };

/** Kennungen mit eigenem Text; für den Test, der sie mit den Anmeldungen vergleicht. */
export const TEXT_CODES: readonly string[] = Object.keys(TEXTS);

/** Text zu einer Kennung mit ihren Werten. */
export function textFor(code: string, params: Record<string, string | number>): ErrorText {
  if (code === UNEXPECTED || !Object.hasOwn(TEXTS, code)) return UNEXPECTED_TEXT;
  const text = (TEXTS as Record<string, ErrorText | ((p: never) => ErrorText)>)[code]!;
  return typeof text === "function" ? text(params as never) : text;
}
