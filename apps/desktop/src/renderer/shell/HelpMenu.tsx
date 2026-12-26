/**
 * The “?” at the right end of every header. Holds what helps from anywhere: the handbook, the “Alle Tasten” (all keys)
 * sheet, the language of the UI and how to cite Feldspur. What the entries do is attached in `Help.tsx`. Help that
 * belongs to one room (legend, “Wie funktioniert das?”) joins with the rooms.
 */
import type { I18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useActiveIds, HELP_COMMANDS } from "../commands/index.ts";
import { type Locale, LOCALE_NAME, LOCALES, setLocale } from "../i18n/index.ts";
import { CommandMenuItem, MenuButton, MenuGroup, MenuItem, MenuSeparator, showToast } from "../ui/index.ts";
import { PROJECT_COMMANDS } from "../project/index.ts";
import { TIMELINE_COMMANDS } from "../rooms/timeline/index.ts";

/**
 * The “?” button at the right end of every header and its menu: the handbook, the sheet with all keys, the language of
 * the UI (a switch says when date fields follow) and how to cite Feldspur, and in the room “Zeitachse” its legend. The
 * menu only lists the entries; what they do is attached once in `Help`, or by the room they belong to.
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
      <CommandMenuItem command={PROJECT_COMMANDS.checkExportFolder} />
      {isOnTimeline && <CommandMenuItem command={TIMELINE_COMMANDS.showLegend} />}
      <MenuSeparator />
      <MenuGroup
        label={t({ comment: "Heading in the help menu above the choice of the UI language", message: "Sprache" })}
      >
        {LOCALES.map((locale) => (
          <MenuItem key={locale} checked={locale === i18n.locale} onSelect={() => switchUILocale(locale, i18n)}>
            {/* plain: says in which language the name is written */}
            <span lang={locale}>{LOCALE_NAME[locale]}</span>
          </MenuItem>
        ))}
      </MenuGroup>
      <MenuSeparator />
      <CommandMenuItem command={HELP_COMMANDS.cite} />
    </MenuButton>
  );
}

/**
 * Switches the UI to another language. Native date fields cannot follow at once: Chromium takes their format from the
 * language it started with (`--lang`, `main/ui-locale.ts`), and the next start takes that from the UI. Unless Feldspur
 * started in the chosen language, a message says so, in that language. Choosing the language already shown does nothing.
 */
function switchUILocale(locale: Locale, i18n: I18n) {
  if (locale === i18n.locale) return;
  setLocale(locale);
  if (new Intl.Locale(navigator.language).language === locale) return;
  // `i18n` is already switched, so the message is in the chosen language (`t` from the render would be the old one).
  showToast({
    tone: "info",
    text: i18n._(
      msg({
        comment: "Message after switching the UI language: native date inputs keep the old date format until restart",
        message: "Datumsfelder schreiben das Datum erst nach einem Neustart von Feldspur in der gewählten Sprache.",
      }),
    ),
  });
}
