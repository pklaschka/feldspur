/**
 * The application menu (menu bar of the window, on the Mac of the screen). The UI builds it from its commands, in its
 * language, and sends it whenever a command starts or stops applying (`apps/desktop/src/renderer/shell/menu.ts`); here
 * it becomes Electron's menu. Choosing a command reports its id back to the UI, which runs it like its key would.
 *
 * Keys are only shown here, not bound, wherever Electron allows that (Windows, Linux): the window binds them itself and
 * follows the keyboard layout (`apps/desktop/src/renderer/commands`). macOS always binds the keys of its menu; there
 * the window still sees a key first, and the menu only gets what the window left alone.
 */
import { app, Menu, type MenuItemConstructorOptions } from "electron";
import { IPC, type AppMenu, type MenuEntry, type MenuRole } from "../shared/api.ts";
import { mainWindow } from "./state.ts";

/** The roles the UI may name; anything else in a message from the window is dropped. */
const ROLES: ReadonlySet<MenuRole> = new Set([
  "about",
  "hide",
  "hideOthers",
  "unhide",
  "quit",
  "cut",
  "copy",
  "paste",
  "selectAll",
  "zoomIn",
  "zoomOut",
  "resetZoom",
  "togglefullscreen",
  "minimize",
  "close",
]);
const MENU_ROLES: ReadonlySet<string> = new Set(["appMenu", "editMenu", "windowMenu", "help"]);

/** What the menu needs from outside; tests pass their own. */
export interface MenuActions {
  /** A command of the UI was chosen. */
  runCommand(id: string): void;
  /** “Originalgröße” (actual size): back to zoom level 0. */
  resetZoom(): void;
}

function entryOptions(entry: MenuEntry, actions: MenuActions): MenuItemConstructorOptions | null {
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
  if (entry.kind !== "role" || !ROLES.has(entry.role)) return null;
  // Not Electron's role: that one comes with Ctrl+0, which opens the overview.
  if (entry.role === "resetZoom") return { label: String(entry.label), click: () => actions.resetZoom() };
  return { role: entry.role, label: String(entry.label) };
}

/**
 * Turns the menus sent by the UI into the template Electron builds its menu from.
 *
 * @param menus As sent by the UI; treated as untrusted, unknown roles and kinds are dropped.
 * @param actions What choosing an entry does.
 * @param development Adds a menu with the developer tools and reload; not in the packaged app.
 */
export function menuTemplate(
  menus: AppMenu[],
  actions: MenuActions,
  development: boolean,
): MenuItemConstructorOptions[] {
  const template = menus.map((menu): MenuItemConstructorOptions => ({
    label: String(menu.label),
    role: menu.role && MENU_ROLES.has(menu.role) ? menu.role : undefined,
    submenu: menu.entries.map((entry) => entryOptions(entry, actions)).filter((options) => options !== null),
  }));
  if (development) template.push({ label: "Development", submenu: [{ role: "reload" }, { role: "toggleDevTools" }] });
  return template;
}

/** Sets the application menu as the UI describes it. */
export function setAppMenu(menus: AppMenu[]): void {
  const actions: MenuActions = {
    runCommand: (id) => mainWindow()?.webContents.send(IPC.menuCommand, id),
    resetZoom: () => mainWindow()?.webContents.setZoomLevel(0),
  };
  Menu.setApplicationMenu(Menu.buildFromTemplate(menuTemplate(menus, actions, !app.isPackaged)));
}
