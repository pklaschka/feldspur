/**
 * The “?” at the right end of every header. Holds what helps from anywhere: the handbook, the “Alle Tasten” (all keys)
 * sheet, the language of the UI and how to cite Feldspur. What the entries do is attached in `Help.tsx`. Help that
 * belongs to one room (legend, “Wie funktioniert das?”) joins with the rooms.
 */
import { useLingui } from "@lingui/react/macro";
import { LOCALES, setLocale, type Locale } from "../i18n/index.ts";
import { CommandMenuItem, MenuButton, MenuGroup, MenuItem, MenuSeparator } from "../ui/index.ts";
import { HELP_COMMANDS } from "./commands.ts";

// Each language is named in its own language, so it can be found even by someone who cannot read the one shown.
const NAME: Record<Locale, string> = { de: "Deutsch", en: "English" };

/**
 * The “?” button at the right end of every header and its menu: the handbook, the sheet with all keys, the language of
 * the UI and how to cite Feldspur. The menu only lists the entries; what they do is attached once in `Help`.
 */
export function HelpMenu() {
  const { i18n, t } = useLingui();
  return (
    <MenuButton
      iconOnly
      icon="help"
      align="end"
      label={t({ comment: "Name of the “?” button in the header that opens the help menu", message: "Hilfe" })}
    >
      <CommandMenuItem command={HELP_COMMANDS.handbook} />
      <CommandMenuItem command={HELP_COMMANDS.keys} />
      <MenuSeparator />
      <MenuGroup
        label={t({ comment: "Heading in the help menu above the choice of the UI language", message: "Sprache" })}
      >
        {LOCALES.map((locale) => (
          <MenuItem key={locale} checked={locale === i18n.locale} onSelect={() => setLocale(locale)}>
            <span lang={locale}>{NAME[locale]}</span>
          </MenuItem>
        ))}
      </MenuGroup>
      <MenuSeparator />
      <CommandMenuItem command={HELP_COMMANDS.cite} />
    </MenuButton>
  );
}
