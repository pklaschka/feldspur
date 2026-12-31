/**
 * The application menu (menu bar) as the UI sends it to the main process (`setMenu`): its menus and entries, and the
 * value lists of what the system's own menu items do.
 *
 * Part of the interface between UI and main process; overview in `apps/desktop/src/shared/api/index.ts`. Everything here must
 * be transferable via IPC (JSON-like data only).
 */
/** One entry of the application menu: a command of the UI, something the system does itself, or a line. */
export type MenuEntry =
  | {
      kind: "command";
      /** Id of the command (`<scope>.<name>`); the main process reports it back when the entry is chosen. */
      id: string;
      label: string;
      /** Key as Electron writes it (`CmdOrCtrl+Shift+Z`); shown in the menu. */
      accelerator?: string;
      enabled: boolean;
    }
  | { kind: "role"; role: MenuRole; label: string }
  | { kind: "separator" };

/** One menu of the menu bar with its entries, texts already in the UI language. */
export interface AppMenu {
  label: string;
  /** Tells macOS which menu this is, so the system adds what belongs there (window list, search in the help menu). */
  role?: SubmenuRole;
  entries: MenuEntry[];
}

/**
 * What the operating system's own menu items can do by themselves (Electron calls these roles); the UI only names
 * them, the main process accepts no others. The keys are Electron's role names.
 */
export const MENU_ROLES = {
  /** The app's name, version and copyright in the system's window. */
  about: true,
  /** Hides the app's windows (macOS). */
  hide: true,
  /** Hides the windows of all other apps (macOS). */
  hideOthers: true,
  /** Shows all hidden windows again (macOS). */
  unhide: true,
  /** Quits the app. */
  quit: true,
  /** Cuts the selection in a text field. */
  cut: true,
  /** Copies the selection. */
  copy: true,
  /** Pastes into a text field. */
  paste: true,
  /** Selects everything in a text field or on the page. */
  selectAll: true,
  /** Zooms the window in. */
  zoomIn: true,
  /** Zooms the window out. */
  zoomOut: true,
  /**
   * Back to zoom level 0. Carried out by the main process without a key: Electron's role brings Ctrl+0, which opens the
   * overview.
   */
  resetZoom: true,
  /** Full screen on and off. */
  togglefullscreen: true,
  /** Minimizes the window. */
  minimize: true,
  /** Closes the window. */
  close: true,
} as const satisfies Record<string, true>;

/** Something the system's own menu item does: the keys of `MENU_ROLES`. */
export type MenuRole = keyof typeof MENU_ROLES;

/** Which menu of the menu bar this is, for macOS (Electron's role for a submenu); it adds what belongs there. */
export const SUBMENU_ROLES = {
  /** The app's own menu in front, named after the app (macOS). */
  appMenu: true,
  /** “Bearbeiten” (edit). */
  editMenu: true,
  /** “Fenster” (window): macOS adds the list of windows. */
  windowMenu: true,
  /** “Hilfe” (help): macOS adds the search through the menus. */
  help: true,
} as const satisfies Record<string, true>;

/** Which menu of the menu bar this is: the keys of `SUBMENU_ROLES`. */
export type SubmenuRole = keyof typeof SUBMENU_ROLES;

/** What “Rückgängig” and “Wiederholen” from the menu do in a focused text field: act on its typing. */
export const TEXT_EDITS = {
  /** Takes back the last typing. */
  undo: true,
  /** Restores typing that was taken back. */
  redo: true,
} as const satisfies Record<string, true>;

/** An action on the typing of a text field: the keys of `TEXT_EDITS`. */
export type TextEdit = keyof typeof TEXT_EDITS;
