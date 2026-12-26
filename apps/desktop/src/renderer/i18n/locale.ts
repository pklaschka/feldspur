/**
 * UI language. German is the source, English the translation; if a text is missing there, the German one appears.
 * Switching takes effect without reloading (`I18nProvider` re-renders after `activate`). The app always starts in
 * German and offers no choice for now, so nothing is remembered. The language of the export is a separate question: it
 * belongs to the project, not to the UI.
 */
import { i18n } from "@lingui/core";
import { DEFAULT_UI_LOCALE } from "../../shared/ui-locale.ts";
import { messages as de } from "./locales/de.po";
import { messages as en } from "./locales/en.po";

export { i18n };

/**
 * Languages the UI is available in, each named in its own language. The first one is the source. Only the codes are
 * used now; the names wait for a choice of language in the app, which can then list them for someone who cannot read
 * the language shown.
 */
const LOCALE_NAME = {
  /** German, the source of every text. */
  de: "Deutsch",
  /** English, translated from German. */
  en: "English",
} as const satisfies Record<string, string>;
/** Code of a UI language. */
export type Locale = keyof typeof LOCALE_NAME;
/** The codes of the UI languages, in the order of `LOCALE_NAME`. */
export const LOCALES = Object.keys(LOCALE_NAME) as readonly Locale[];

i18n.load({ de, en });
i18n.activate(DEFAULT_UI_LOCALE);
// Screen readers pick their voice from `lang`, so it must match from the first frame, not only after a switch.
if (globalThis.document) globalThis.document.documentElement.lang = i18n.locale;

/**
 * Switches the UI and sets `lang` on the document, until the next start. Nothing is remembered: while the app offers
 * no choice of language, a remembered “English” would leave no way back to German. Only the gallery and tests switch.
 */
export function setLocale(locale: Locale): void {
  i18n.activate(locale);
  if (globalThis.document) globalThis.document.documentElement.lang = locale;
}
