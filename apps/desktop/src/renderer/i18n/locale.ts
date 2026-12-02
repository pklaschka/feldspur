/**
 * Sprache der Oberfläche. Deutsch ist die Quelle, Englisch die Übersetzung; fehlt dort ein Text, erscheint der
 * deutsche. Der Wechsel wirkt ohne Neuladen (`I18nProvider` zeichnet nach `activate` neu) und bleibt auf diesem
 * Rechner gemerkt. Die Sprache der Ausgabe ist eine eigene Frage: Sie hängt am Projekt, nicht an der Oberfläche.
 */
import { i18n } from "@lingui/core";
import { messages as de } from "./locales/de.po";
import { messages as en } from "./locales/en.po";

/** Sprachen, in denen es die Oberfläche gibt; die erste ist die Quelle. */
export const LOCALES = ["de", "en"] as const;
/** Kürzel einer Sprache der Oberfläche. */
export type Locale = (typeof LOCALES)[number];

/** Schlüssel, unter dem die gewählte Sprache in `localStorage` liegt. */
const STORAGE_KEY = "feldspur.sprache";

const isLocale = (value: unknown): value is Locale => LOCALES.includes(value as Locale);

/** Gemerkte Wahl, sonst die Sprache des Systems, sonst Deutsch. Ohne Speicher gilt die Wahl bis zum Neustart. */
function initialLocale(): Locale {
  try {
    const stored = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (isLocale(stored)) return stored;
  } catch {
    // gesperrter Speicher: weiter mit der Sprache des Systems
  }
  const system = globalThis.navigator?.language?.slice(0, 2);
  return isLocale(system) ? system : "de";
}

i18n.load({ de, en });
i18n.activate(initialLocale());

/** Schaltet die Oberfläche um, setzt `lang` am Dokument und merkt sich die Wahl auf diesem Rechner. */
export function setLocale(locale: Locale): void {
  i18n.activate(locale);
  if (globalThis.document) globalThis.document.documentElement.lang = locale;
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, locale);
  } catch {
    // ohne Speicher gilt die Wahl bis zum Neustart
  }
}

export { i18n };
