/**
 * UI language. German is the source, English the translation; if a text is missing there, the German one appears.
 * Switching takes effect without reloading (`I18nProvider` re-renders after `activate`) and is remembered on this
 * machine. The language of the export is a separate question: it belongs to the project, not to the UI.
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

/** Key under which the chosen language is stored in `localStorage`. */
const STORAGE_KEY = "feldspur.language";

i18n.load({ de, en });
i18n.activate(getInitialLocale());
// Screen readers pick their voice from `lang`, so it must match from the first frame, not only after a switch.
if (globalThis.document) globalThis.document.documentElement.lang = i18n.locale;

/** Switches the UI, sets `lang` on the document and remembers the choice on this machine. */
export function setLocale(locale: Locale): void {
  i18n.activate(locale);
  if (globalThis.document) globalThis.document.documentElement.lang = locale;
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, locale);
  } catch {
    // without storage the choice lasts until restart
  }
}

/**
 * Remembered choice, otherwise German, whatever the system language is: German is the main language, English only on
 * request (`setLocale`; no menu offers the choice for now). Without storage the choice lasts until restart.
 */
function getInitialLocale(): Locale {
  try {
    const stored = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (isLocale(stored)) return stored;
  } catch {
    // blocked storage: start in German
  }
  return DEFAULT_UI_LOCALE;
}

function isLocale(value: unknown): value is Locale {
  return LOCALES.includes(value as Locale);
}
