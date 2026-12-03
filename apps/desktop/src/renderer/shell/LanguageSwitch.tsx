/**
 * Switch the UI language. Provisionally at the foot of the bar so the catalog can be checked; the language choice gets
 * its place with the settings (stage 2 of the implementation plan, #251).
 */
import { useLingui } from "@lingui/react/macro";
import { LOCALES, setLocale, type Locale } from "../i18n/index.ts";

// Each language is named in its own language, so it can be found even by someone who cannot read the one shown.
const NAME: Record<Locale, string> = { de: "Deutsch", en: "English" };

/** Buttons that switch the UI language. */
export function LanguageSwitch() {
  const { i18n, t } = useLingui();
  return (
    <div
      role="group"
      aria-label={t({
        comment: "Name of the group of buttons that switch the UI language",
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
