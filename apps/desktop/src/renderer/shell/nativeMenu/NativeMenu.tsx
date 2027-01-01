/**
 * Keeps the application menu (menu bar) in step with the UI: sends it to the main process in the UI language, again
 * whenever a command starts or stops applying, and runs the command chosen there. Sends the texts of the system's
 * own windows (file dialogs and more) and the UI's language along, again when the language changes. Mounted once at the root, so the menu
 * is there on the start page too.
 */
import { useLingui } from "@lingui/react";
import { useEffect } from "react";
import { getCurrentPlatform, runCommand, useActiveIds } from "../../commands/index.ts";
import { useErrorToast } from "../../errors/index.ts";
import { usePlatform } from "../../platform/index.ts";
import { ALL_COMMANDS } from "../commands.ts";
import { getAppMenus, getMenuAction } from "./menu.ts";
import { getNativeTexts } from "./nativeTexts.ts";

/**
 * Keeps the application menu of the operating system (the menu bar) in step with the UI. It sends the menu to the
 * main process in the language of the UI, again whenever a command starts or stops applying, and runs the command
 * that was chosen in the menu. It also sends the texts of the system's own windows (file dialogs, the question before
 * closing during an export, the about panel) and the UI's language (which the next start takes for native date
 * fields), again when the language changes. Draws nothing: the menu belongs to the
 * system. Mount it exactly once at the root, so the menu is there on the start page too.
 */
export function NativeMenu() {
  const { i18n } = useLingui();
  const platform = usePlatform();
  // Nobody waits for these calls; if one fails, the message says so instead of a menu that silently stays old.
  const showErrorToast = useErrorToast();
  const activeCommandIds = useActiveIds(ALL_COMMANDS);
  const { locale } = i18n;
  // `locale` is named so the menu is sent again when the language changes; `i18n` itself stays the same object.
  useEffect(() => {
    platform
      .setMenu(getAppMenus(i18n, getCurrentPlatform(), new Set(activeCommandIds.split("|"))))
      .catch(showErrorToast);
  }, [platform, i18n, locale, activeCommandIds, showErrorToast]);
  // Syncs the texts of the system's dialogs with the language.
  useEffect(() => {
    platform.setNativeTexts(getNativeTexts(i18n)).catch(showErrorToast);
  }, [platform, i18n, locale, showErrorToast]);
  // Native date fields write dates in the language Chromium starts with: the next start takes this one.
  useEffect(() => {
    platform.rememberUILocale(locale).catch(showErrorToast);
  }, [platform, locale, showErrorToast]);
  // Syncs the commands with the system's menu: an item chosen there runs here.
  useEffect(
    () =>
      platform.onMenuCommand((commandId) => {
        const menuAction = getMenuAction(commandId, document.activeElement);
        if (!menuAction) return;
        if ("edit" in menuAction) platform.editText(menuAction.edit).catch(showErrorToast);
        else runCommand(menuAction.run);
      }),
    [platform, showErrorToast],
  );
  return null;
}
