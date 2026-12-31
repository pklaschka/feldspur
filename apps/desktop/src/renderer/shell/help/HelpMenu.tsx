/**
 * The “?” at the right end of every header. Holds what helps from anywhere: the handbook, the “Alle Tasten” (all keys)
 * sheet and how to cite Feldspur. What the entries do is attached in `Help.tsx`. Help that belongs to one room
 * (legend, “Wie funktioniert das?”) joins with the rooms.
 */
import { useLingui } from "@lingui/react/macro";
import { useActiveIds, HELP_COMMANDS } from "../../commands/index.ts";
import { CommandMenuItem, MenuButton, MenuSeparator } from "../../ui/index.ts";
import { PROJECT_COMMANDS } from "../../project/index.ts";
import { TIMELINE_COMMANDS } from "../../rooms/timeline/index.ts";

/**
 * The “?” button at the right end of every header and its menu: the handbook, the sheet with all keys, checking the
 * checksums of an export, in the room “Zeitachse” its legend, and how to cite Feldspur. The menu only lists the
 * entries; what they do is attached once in `Help`, or by the room they belong to. The UI has no choice of language
 * for now (Zuri, 26.12.2026): `setLocale` in `i18n` stays, only its entries left this menu.
 */
export function HelpMenu() {
  const { t } = useLingui();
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
      <CommandMenuItem command={HELP_COMMANDS.cite} />
    </MenuButton>
  );
}
