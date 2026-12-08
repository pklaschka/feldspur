/**
 * The “?” at the right end of every header. Holds what helps from anywhere; for now the language of the UI. Manual,
 * “Alle Tasten” and citing follow in a later step of stage 2 of the implementation plan (#251).
 */
import { useLingui } from "@lingui/react/macro";
import { LOCALES, setLocale, type Locale } from "../i18n/index.ts";
import { MenuButton, MenuItem } from "../ui/index.ts";

// Each language is named in its own language, so it can be found even by someone who cannot read the one shown.
const NAME: Record<Locale, string> = { de: "Deutsch", en: "English" };

/** Menu button “Hilfe” with the choice of the UI language. */
export function HelpMenu() {
  const { i18n, t } = useLingui();
  return (
    <MenuButton
      iconOnly
      icon="help"
      align="end"
      label={t({ comment: "Name of the “?” button in the header that opens the help menu", message: "Hilfe" })}
    >
      {LOCALES.map((locale) => (
        <MenuItem key={locale} checked={locale === i18n.locale} onSelect={() => setLocale(locale)}>
          <span lang={locale}>{NAME[locale]}</span>
        </MenuItem>
      ))}
    </MenuButton>
  );
}
