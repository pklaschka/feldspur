/**
 * Sprache der Oberfläche umschalten. Vorläufig am Fuß der Leiste, damit sich der Katalog prüfen lässt; die
 * Sprachwahl bekommt ihren Platz mit den Einstellungen (Stufe 2 des Umsetzungsplans, #251).
 */
import { useLingui } from "@lingui/react/macro";
import { LOCALES, setLocale, type Locale } from "../i18n/index.ts";

// Jede Sprache heißt in der eigenen Sprache, damit man sie auch findet, wenn man die gezeigte nicht liest.
const NAME: Record<Locale, string> = { de: "Deutsch", en: "English" };

/** Knöpfe, die die Sprache der Oberfläche umschalten. */
export function LanguageSwitch() {
  const { i18n, t } = useLingui();
  return (
    <div
      role="group"
      aria-label={t({
        comment: "Name der Gruppe von Knöpfen, die die Sprache der Oberfläche umschalten",
        message: "Sprache",
      })}
      className="mt-auto flex gap-2 text-rail-muted"
    >
      {LOCALES.map((locale) => (
        <button
          key={locale}
          type="button"
          lang={locale}
          aria-pressed={locale === i18n.locale}
          className="rounded px-2 py-1 aria-pressed:bg-rail-active aria-pressed:text-rail-ink"
          onClick={() => setLocale(locale)}
        >
          {NAME[locale]}
        </button>
      ))}
    </div>
  );
}
