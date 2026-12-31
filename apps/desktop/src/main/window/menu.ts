/**
 * The application menu (menu bar of the window, on the Mac of the screen). The UI builds it from its commands, in its
 * language, and sends it whenever a command starts or stops applying (`apps/desktop/src/renderer/shell/nativeMenu/menu.ts`); here
 * it becomes Electron's menu. Choosing a command reports its id back to the UI, which runs it like its key would.
 *
 * Keys are only shown here, not bound, wherever Electron allows that (Windows, Linux): the window binds them itself and
 * follows the keyboard layout (`apps/desktop/src/renderer/commands`). macOS always binds the keys of its menu; there
 * the window still sees a key first, and the menu gets what the window left alone, which includes a space typed into a
 * field. So on the Mac the UI sends no keys without Cmd or Option (`showsKeyInMenu` in `renderer/shell/nativeMenu/menu.ts`).
 */
import { app, Menu, type MenuItemConstructorOptions } from "electron";
import { IPC, MENU_ROLES, SUBMENU_ROLES, type AppMenu, type MenuEntry } from "../../shared/api/index.ts";
import { getMainWindow } from "./main-window.ts";

/** What the menu needs from outside; tests pass their own. */
export interface MenuActions {
  /** A command of the UI was chosen. */
  runCommand(id: string): void;
  /** “Originalgröße” (actual size): back to zoom level 0. */
  resetZoom(): void;
}

/** Sets the application menu as the UI describes it. */
export function setAppMenu(menus: AppMenu[]): void {
  const actions: MenuActions = {
    runCommand: (id) => getMainWindow()?.webContents.send(IPC.menuCommand, id),
    resetZoom: () => getMainWindow()?.webContents.setZoomLevel(0),
  };
  Menu.setApplicationMenu(Menu.buildFromTemplate(getMenuTemplate(menus, actions, !app.isPackaged)));
}

/**
 * Turns the menus sent by the UI into the template Electron builds its menu from.
 *
 * @param menus As sent by the UI; treated as untrusted, unknown roles and kinds are dropped.
 * @param actions What choosing an entry does.
 * @param development Adds a menu with the developer tools and reload; not in the packaged app.
 */
export function getMenuTemplate(
  menus: AppMenu[],
  actions: MenuActions,
  development: boolean,
): MenuItemConstructorOptions[] {
  const template = menus.map((menu): MenuItemConstructorOptions => ({
    label: String(menu.label),
    role: menu.role && Object.hasOwn(SUBMENU_ROLES, menu.role) ? menu.role : undefined,
    submenu: menu.entries.map((entry) => toMenuItemOptions(entry, actions)).filter((options) => options !== null),
  }));
  if (development) template.push({ label: "Development", submenu: [{ role: "reload" }, { role: "toggleDevTools" }] });
  return template;
}

/**
 * One entry sent by the UI as Electron's menu item.
 *
 * @returns `null` for an entry Electron shall not get: an unknown kind or a role outside `MENU_ROLES`.
 */
function toMenuItemOptions(entry: MenuEntry, actions: MenuActions): MenuItemConstructorOptions | null {
  if (entry.kind === "separator") return { type: "separator" };
  if (entry.kind === "command")
    return {
      label: String(entry.label),
      accelerator: entry.accelerator ? String(entry.accelerator) : undefined,
      // Ignored on macOS, where the menu always binds its keys.
      registerAccelerator: false,
      enabled: entry.enabled === true,
      click: () => actions.runCommand(String(entry.id)),
    };
  if (entry.kind !== "role" || !Object.hasOwn(MENU_ROLES, entry.role)) return null;
  // Not Electron's role: that one comes with Ctrl+0, which opens the overview.
  if (entry.role === "resetZoom") return { label: String(entry.label), click: () => actions.resetZoom() };
  return { role: entry.role, label: String(entry.label) };
}
