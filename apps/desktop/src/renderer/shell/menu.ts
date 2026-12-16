/**
 * The application menu, built from the command registry: every entry that does something in the UI is a command, so the
 * menu, the buttons and the keys cannot drift apart. The main process turns the result into the system's menu
 * (`apps/desktop/src/main/menu.ts`) and reports back which command was chosen.
 */
import type { I18n, MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import type { AppMenu, MenuEntry, MenuRole, TextEdit } from "../../shared/api.ts";
import { toAccelerator, getKeysOn, type Command, type KeyPlatform } from "../commands/index.ts";
import { PROJECT_COMMANDS, SESSION_COMMANDS } from "../project/index.ts";
import { MATERIAL_COMMANDS } from "../rooms/material/index.ts";
import { TIMELINE_COMMANDS } from "../rooms/timeline/index.ts";
import { ALL_COMMANDS, EDIT_COMMANDS, HELP_COMMANDS, NAV_COMMANDS, ROOM_COMMANDS } from "./commands.ts";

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
  const table: Readonly<Record<string, TextEdit>> = TEXT_EDIT;
  return Object.hasOwn(table, id) ? table[id] : undefined;
}

const LINE: MenuEntry = { kind: "separator" };

/**
 * Builds the application menu in the UI language.
 *
 * @param i18n Translates the names.
 * @param platform The system; the Mac has the app's own menu in front, which also holds “Beenden” (quit).
 * @param active Ids of the commands that currently apply; the others are greyed out.
 */
// long-function: one list per menu, read top to bottom like the menu bar itself
export function getAppMenus(i18n: I18n, platform: KeyPlatform, active: ReadonlySet<string>): AppMenu[] {
  const toRoleEntry = (name: MenuRole): MenuEntry => ({ kind: "role", role: name, label: i18n._(ROLE[name]) });
  const toCommandEntry = (item: Command): MenuEntry => {
    const key = getKeysOn(item, platform)[0];
    return {
      kind: "command",
      id: item.id,
      label: i18n._(item.label),
      accelerator: key ? toAccelerator(key) : undefined,
      // Undo and redo always have the typing in a text field to act on.
      enabled: active.has(item.id) || getTextEdit(item.id) !== undefined,
    };
  };
  const isMac = platform === "mac";
  const file = [
    toCommandEntry(PROJECT_COMMANDS.newProject),
    toCommandEntry(PROJECT_COMMANDS.openProject),
    LINE,
    toCommandEntry(SESSION_COMMANDS.newSession),
    toCommandEntry(SESSION_COMMANDS.sessionDetails),
    toCommandEntry(SESSION_COMMANDS.renameSession),
    toCommandEntry(SESSION_COMMANDS.deleteSession),
    LINE,
    toCommandEntry(MATERIAL_COMMANDS.collectFiles),
    toCommandEntry(MATERIAL_COMMANDS.collectFolders),
    toCommandEntry(MATERIAL_COMMANDS.checkOriginals),
    toCommandEntry(MATERIAL_COMMANDS.searchOriginals),
    LINE,
    toCommandEntry(PROJECT_COMMANDS.openBackup),
  ];
  return [
    ...(isMac
      ? [
          {
            label: "Feldspur",
            role: "appMenu" as const,
            entries: [
              toRoleEntry("about"),
              LINE,
              toRoleEntry("hide"),
              toRoleEntry("hideOthers"),
              toRoleEntry("unhide"),
              LINE,
              toRoleEntry("quit"),
            ],
          },
        ]
      : []),
    // On the Mac, quitting belongs to the app's own menu.
    { label: i18n._(TITLE.file), entries: isMac ? file : [...file, LINE, toRoleEntry("quit")] },
    {
      label: i18n._(TITLE.edit),
      role: "editMenu",
      entries: [
        toCommandEntry(EDIT_COMMANDS.undo),
        toCommandEntry(EDIT_COMMANDS.redo),
        LINE,
        toRoleEntry("cut"),
        toRoleEntry("copy"),
        toRoleEntry("paste"),
        toRoleEntry("selectAll"),
        toCommandEntry(MATERIAL_COMMANDS.chooseNone),
        toCommandEntry(TIMELINE_COMMANDS.removeAnchor),
        LINE,
        toCommandEntry(NAV_COMMANDS.search),
      ],
    },
    {
      label: i18n._(TITLE.view),
      entries: [
        toCommandEntry(NAV_COMMANDS.overview),
        ...Object.values(ROOM_COMMANDS).map(toCommandEntry),
        LINE,
        toCommandEntry(TIMELINE_COMMANDS.togglePlayback),
        toCommandEntry(TIMELINE_COMMANDS.closeFileInspector),
        LINE,
        toCommandEntry(NAV_COMMANDS.messages),
        LINE,
        toRoleEntry("zoomIn"),
        toRoleEntry("zoomOut"),
        toRoleEntry("resetZoom"),
        toRoleEntry("togglefullscreen"),
      ],
    },
    { label: i18n._(TITLE.window), role: "windowMenu", entries: [toRoleEntry("minimize"), toRoleEntry("close")] },
    {
      label: i18n._(TITLE.help),
      role: "help",
      entries: [
        toCommandEntry(HELP_COMMANDS.handbook),
        toCommandEntry(HELP_COMMANDS.keys),
        toCommandEntry(TIMELINE_COMMANDS.showLegend),
        LINE,
        toCommandEntry(HELP_COMMANDS.cite),
        ...(isMac ? [] : [LINE, toRoleEntry("about")]),
      ],
    },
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
  const command = ALL_COMMANDS.find((item) => item.id === id);
  if (!command) return null;
  const typing = focused instanceof HTMLElement && (focused.matches("input, textarea") || focused.isContentEditable);
  const textEdit = getTextEdit(id);
  return textEdit && typing ? { edit: textEdit } : { run: command };
}
