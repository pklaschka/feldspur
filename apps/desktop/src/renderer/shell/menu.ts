/**
 * The application menu, built from the command registry: every entry that does something in the UI is a command, so the
 * menu, the buttons and the keys cannot drift apart. The main process turns the result into the system's menu
 * (`apps/desktop/src/main/menu.ts`) and reports back which command was chosen.
 */
import type { I18n, MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import type { AppMenu, MenuEntry, MenuRole, TextEdit } from "../../shared/api.ts";
import { HELP_COMMANDS, toAccelerator, getKeysOn, type Command, type KeyPlatform } from "../commands/index.ts";
import { PROJECT_COMMANDS, SESSION_COMMANDS } from "../project/index.ts";
import { MATERIAL_COMMANDS } from "../rooms/material/index.ts";
import { TIMELINE_COMMANDS } from "../rooms/timeline/index.ts";
import { ALL_COMMANDS, EDIT_COMMANDS, NAV_COMMANDS, ROOM_COMMANDS } from "./commands.ts";

/** Names of what the system does itself; it has no texts in our languages for them. */
const ROLE = {
  // lingui-set comment="Entry in the application menu (menu bar), named as usual on desktop systems"
  about: msg`Über Feldspur`,
  hide: msg`Feldspur ausblenden`,
  hideOthers: msg`Andere ausblenden`,
  unhide: msg`Alle einblenden`,
  quit: msg`Feldspur beenden`,
  cut: msg`Ausschneiden`,
  copy: msg`Kopieren`,
  paste: msg`Einfügen`,
  selectAll: msg`Alles auswählen`,
  zoomIn: msg`Vergrößern`,
  zoomOut: msg`Verkleinern`,
  resetZoom: msg`Originalgröße`,
  togglefullscreen: msg`Vollbild`,
  minimize: msg`Minimieren`,
  close: msg`Fenster schließen`,
  // lingui-reset
} as const satisfies Record<MenuRole, MessageDescriptor>;

/** Titles of the menus in the menu bar. */
const TITLE = {
  // lingui-set comment="Title of a menu in the application menu (menu bar)"
  file: msg`Datei`,
  edit: msg`Bearbeiten`,
  view: msg`Ansicht`,
  window: msg`Fenster`,
  help: msg`Hilfe`,
  // lingui-reset
} as const satisfies Record<string, MessageDescriptor>;

/** In a text field, these two entries act on the typing, as their keys do there. */
const TEXT_EDIT = {
  [EDIT_COMMANDS.undo.id]: "undo",
  [EDIT_COMMANDS.redo.id]: "redo",
} as const satisfies Record<string, TextEdit>;

/** What the command with this id does to the typing in a text field; `undefined` for every other command. */
function getTextEdit(id: string): TextEdit | undefined {
  const textEditTable: Readonly<Record<string, TextEdit>> = TEXT_EDIT;
  return Object.hasOwn(textEditTable, id) ? textEditTable[id] : undefined;
}

/** A line between groups of entries. */
const SEPARATOR: MenuEntry = { kind: "separator" };

/** Makes the entries of the menu bar: a role of the system, or a command with its first key and whether it applies. */
interface MenuEntryMaker {
  toRoleEntry: (menuRole: MenuRole) => MenuEntry;
  toCommandEntry: (command: Command) => MenuEntry;
}

/**
 * Builds the application menu in the UI language: one function per menu, read top to bottom like the menu bar.
 *
 * @param i18n Translates the names.
 * @param platform The system; the Mac has the app's own menu in front, which also holds “Beenden” (quit).
 * @param active Ids of the commands that currently apply; the others are greyed out.
 */
export function getAppMenus(i18n: I18n, platform: KeyPlatform, active: ReadonlySet<string>): AppMenu[] {
  const entryMaker: MenuEntryMaker = {
    toRoleEntry: (menuRole) => ({ kind: "role", role: menuRole, label: i18n._(ROLE[menuRole]) }),
    toCommandEntry: (command) => {
      const firstKey = getKeysOn(command, platform)[0];
      return {
        kind: "command",
        id: command.id,
        label: i18n._(command.label),
        accelerator: firstKey ? toAccelerator(firstKey) : undefined,
        // Undo and redo always have the typing in a text field to act on.
        enabled: active.has(command.id) || getTextEdit(command.id) !== undefined,
      };
    },
  };
  const isMac = platform === "mac";
  const { toRoleEntry } = entryMaker;
  return [
    ...(isMac ? [getMacAppMenu(entryMaker)] : []),
    // On the Mac, quitting belongs to the app's own menu.
    {
      label: i18n._(TITLE.file),
      entries: isMac ? getFileEntries(entryMaker) : [...getFileEntries(entryMaker), SEPARATOR, toRoleEntry("quit")],
    },
    { label: i18n._(TITLE.edit), role: "editMenu", entries: getEditEntries(entryMaker) },
    { label: i18n._(TITLE.view), entries: getViewEntries(entryMaker) },
    { label: i18n._(TITLE.window), role: "windowMenu", entries: [toRoleEntry("minimize"), toRoleEntry("close")] },
    { label: i18n._(TITLE.help), role: "help", entries: getHelpEntries(entryMaker, isMac) },
  ];
}

/** The Mac's own menu of the app, in front of all others: about, hiding, and quitting. */
function getMacAppMenu({ toRoleEntry }: MenuEntryMaker): AppMenu {
  return {
    label: "Feldspur",
    role: "appMenu",
    entries: [
      toRoleEntry("about"),
      SEPARATOR,
      toRoleEntry("hide"),
      toRoleEntry("hideOthers"),
      toRoleEntry("unhide"),
      SEPARATOR,
      toRoleEntry("quit"),
    ],
  };
}

/** The menu “Datei”: projects, sessions, collecting and the originals, backups. */
function getFileEntries({ toCommandEntry }: MenuEntryMaker): MenuEntry[] {
  return [
    toCommandEntry(PROJECT_COMMANDS.newProject),
    toCommandEntry(PROJECT_COMMANDS.openProject),
    SEPARATOR,
    toCommandEntry(SESSION_COMMANDS.newSession),
    toCommandEntry(SESSION_COMMANDS.sessionDetails),
    toCommandEntry(SESSION_COMMANDS.renameSession),
    toCommandEntry(SESSION_COMMANDS.deleteSession),
    SEPARATOR,
    toCommandEntry(MATERIAL_COMMANDS.collectFiles),
    toCommandEntry(MATERIAL_COMMANDS.collectFolders),
    toCommandEntry(MATERIAL_COMMANDS.checkOriginals),
    toCommandEntry(MATERIAL_COMMANDS.searchOriginals),
    SEPARATOR,
    toCommandEntry(PROJECT_COMMANDS.openBackup),
  ];
}

/** The menu “Bearbeiten”: undo and redo, the clipboard, choosing nothing, removing an anchor, and the search. */
function getEditEntries({ toRoleEntry, toCommandEntry }: MenuEntryMaker): MenuEntry[] {
  return [
    toCommandEntry(EDIT_COMMANDS.undo),
    toCommandEntry(EDIT_COMMANDS.redo),
    SEPARATOR,
    toRoleEntry("cut"),
    toRoleEntry("copy"),
    toRoleEntry("paste"),
    toRoleEntry("selectAll"),
    toCommandEntry(MATERIAL_COMMANDS.chooseNone),
    toCommandEntry(TIMELINE_COMMANDS.removeAnchor),
    SEPARATOR,
    toCommandEntry(NAV_COMMANDS.search),
  ];
}

/** The menu “Ansicht”: the overview and the rooms, playback, the messages, and the size of the window's content. */
function getViewEntries({ toRoleEntry, toCommandEntry }: MenuEntryMaker): MenuEntry[] {
  return [
    toCommandEntry(NAV_COMMANDS.overview),
    ...Object.values(ROOM_COMMANDS).map(toCommandEntry),
    SEPARATOR,
    toCommandEntry(TIMELINE_COMMANDS.togglePlayback),
    toCommandEntry(TIMELINE_COMMANDS.closeFileInspector),
    SEPARATOR,
    toCommandEntry(NAV_COMMANDS.messages),
    SEPARATOR,
    toRoleEntry("zoomIn"),
    toRoleEntry("zoomOut"),
    toRoleEntry("resetZoom"),
    toRoleEntry("togglefullscreen"),
  ];
}

/** The menu “Hilfe”; outside the Mac it also holds “Über Feldspur”, which the Mac keeps in the app's own menu. */
function getHelpEntries({ toRoleEntry, toCommandEntry }: MenuEntryMaker, isMac: boolean): MenuEntry[] {
  return [
    toCommandEntry(HELP_COMMANDS.handbook),
    toCommandEntry(HELP_COMMANDS.keys),
    toCommandEntry(TIMELINE_COMMANDS.showLegend),
    SEPARATOR,
    toCommandEntry(HELP_COMMANDS.cite),
    ...(isMac ? [] : [SEPARATOR, toRoleEntry("about")]),
  ];
}

/** What choosing an entry does: run a command of the UI, or act on the typing in the focused text field. */
export type MenuAction = { run: Command } | { edit: TextEdit };

/**
 * Decides what an entry chosen in the application menu does.
 *
 * @param id Id of the command, as the main process reports it.
 * @param focused The element holding keyboard focus (`document.activeElement`).
 * @returns `null` for an id that is no registered command.
 */
export function getMenuAction(id: string, focused: Element | null): MenuAction | null {
  const command = ALL_COMMANDS.find((candidateCommand) => candidateCommand.id === id);
  if (!command) return null;
  const typing = focused instanceof HTMLElement && (focused.matches("input, textarea") || focused.isContentEditable);
  const textEdit = getTextEdit(id);
  return textEdit && typing ? { edit: textEdit } : { run: command };
}
