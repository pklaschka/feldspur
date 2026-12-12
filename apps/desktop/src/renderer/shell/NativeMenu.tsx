/**
 * Keeps the application menu (menu bar) in step with the UI: sends it to the main process in the UI language, again
 * whenever a command starts or stops applying, and runs the command chosen there. Mounted once at the root, so the menu
 * is there on the start page too.
 */
import { useLingui } from "@lingui/react";
import { useEffect } from "react";
import { getCurrentPlatform, runCommand, useActiveIds } from "../commands/index.ts";
import { usePlatform } from "../platform/index.ts";
import { ALL_COMMANDS } from "./commands.ts";
import { getAppMenus, getMenuAction } from "./menu.ts";

/**
 * Keeps the application menu of the operating system (the menu bar) in step with the UI. It sends the menu to the
 * main process in the language of the UI, again whenever a command starts or stops applying, and runs the command
 * that was chosen in the menu. Draws nothing: the menu belongs to the system. Mount it exactly once at the root, so
 * the menu is there on the start page too.
 */
export function NativeMenu() {
  const { i18n } = useLingui();
  const platform = usePlatform();
  const active = useActiveIds(ALL_COMMANDS);
  const { locale } = i18n;
  // `locale` is named so the menu is sent again when the language changes; `i18n` itself stays the same object.
  useEffect(() => {
    void platform.setMenu(getAppMenus(i18n, getCurrentPlatform(), new Set(active.split("|"))));
  }, [platform, i18n, locale, active]);
  useEffect(
    () =>
      platform.onMenuCommand((id) => {
        const action = getMenuAction(id, document.activeElement);
        if (!action) return;
        if ("edit" in action) void platform.editText(action.edit);
        else runCommand(action.run);
      }),
    [platform],
  );
  return null;
}
