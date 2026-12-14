/**
 * The “?” at the right end of every header. Holds what helps from anywhere: the handbook, the “Alle Tasten” (all keys)
 * sheet, the language of the UI and how to cite Feldspur. What the entries do is attached in `Help.tsx`. Help that
 * belongs to one room (legend, “Wie funktioniert das?”) joins with the rooms.
 */
import { useLingui } from "@lingui/react/macro";
import { useActiveIds } from "../commands/index.ts";
import { LOCALE_NAME, LOCALES, setLocale } from "../i18n/index.ts";
import { CommandMenuItem, MenuButton, MenuGroup, MenuItem, MenuSeparator } from "../ui/index.ts";
import { TIMELINE_COMMANDS } from "../rooms/timeline/index.ts";
import { HELP_COMMANDS } from "./commands.ts";

/**
 * The “?” button at the right end of every header and its menu: the handbook, the sheet with all keys, the language of
 * the UI and how to cite Feldspur, and in the room “Zeitachse” its legend. The menu only lists the entries; what they
 * do is attached once in `Help`, or by the room they belong to.
 */
export function HelpMenu() {
  const { i18n, t } = useLingui();
  // The legend belongs to the time axis: listed only while that room has attached it.
  const isOnTimeline = useActiveIds([TIMELINE_COMMANDS.showLegend]) !== "";
  return (
    <MenuButton
      iconOnly
      icon="help"
      align="end"
      label={t({ comment: "Name of the “?” button in the header that opens the help menu", message: "Hilfe" })}
    >
      <CommandMenuItem command={HELP_COMMANDS.handbook} />
      <CommandMenuItem command={HELP_COMMANDS.keys} />
      {isOnTimeline && <CommandMenuItem command={TIMELINE_COMMANDS.showLegend} />}
      <MenuSeparator />
      <MenuGroup
        label={t({ comment: "Heading in the help menu above the choice of the UI language", message: "Sprache" })}
      >
        {LOCALES.map((locale) => (
          <MenuItem key={locale} checked={locale === i18n.locale} onSelect={() => setLocale(locale)}>
            <span lang={locale}>{LOCALE_NAME[locale]}</span>
          </MenuItem>
        ))}
      </MenuGroup>
      <MenuSeparator />
      <CommandMenuItem command={HELP_COMMANDS.cite} />
    </MenuButton>
  );
}
