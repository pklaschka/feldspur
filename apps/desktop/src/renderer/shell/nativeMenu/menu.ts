/**
 * The application menu, built from the command registry: every entry that does something in the UI is a command, so the
 * menu, the buttons and the keys cannot drift apart. The main process turns the result into the system's menu
 * (`apps/desktop/src/main/window/menu.ts`) and reports back which command was chosen.
 */
import type { I18n, MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import type { AppMenu, MenuEntry, MenuRole, TextEdit } from "../../../shared/api/index.ts";
import { HELP_COMMANDS, toAccelerator, getKeysOn, type Command, type KeyPlatform } from "../../commands/index.ts";
import { PROJECT_COMMANDS, SESSION_COMMANDS } from "../../project/index.ts";
import { MATERIAL_COMMANDS } from "../../rooms/material/index.ts";
import { EXPORT_COMMANDS } from "../../rooms/export/index.ts";
import { PREVIEW_COMMANDS } from "../../rooms/preview/index.ts";
import { TIMELINE_COMMANDS } from "../../rooms/timeline/index.ts";
import { TRANSCRIPTION_COMMANDS } from "../../rooms/transcription/index.ts";
import { ALL_COMMANDS, EDIT_COMMANDS, NAV_COMMANDS, ROOM_COMMANDS } from "../commands.ts";

/** What choosing an entry does: run a command of the UI, or act on the typing in the focused text field. */
export type MenuAction = { run: Command } | { edit: TextEdit };

/** Makes the entries of the menu bar: a role of the system, or a command with its first key and whether it applies. */
interface MenuEntryMaker {
  toRoleEntry: (menuRole: MenuRole) => MenuEntry;
  toCommandEntry: (command: Command) => MenuEntry;
}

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

/** A line between groups of entries. */
const SEPARATOR: MenuEntry = { kind: "separator" };

/** Modifier keys that keep a key from typing: with one of them, a key in a text field is no input. */
const NON_TYPING_MODIFIERS = new Set(["Mod", "Alt"]);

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
        accelerator: firstKey && showsKeyInMenu(firstKey, platform) ? toAccelerator(firstKey) : undefined,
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
  const typingElement = findFocusedInFrames(focused);
  // No `instanceof HTMLElement`: an element inside a frame is of that frame's classes, not of this window's.
  const typing =
    typingElement !== null &&
    (typingElement.matches("input, textarea") || Reflect.get(typingElement, "isContentEditable") === true);
  const textEdit = getTextEdit(id);
  return textEdit && typing ? { edit: textEdit } : { run: command };
}

/** What the command with this id does to the typing in a text field; `undefined` for every other command. */
function getTextEdit(id: string): TextEdit | undefined {
  const textEditTable: Readonly<Record<string, TextEdit>> = TEXT_EDIT;
  return Object.hasOwn(textEditTable, id) ? textEditTable[id] : undefined;
}

/**
 * Whether the menu may show (and so on the Mac bind) this key. On macOS the menu takes every key the window did not
 * handle, and a focused field, button or switch leaves Space, Delete and Esc unhandled on purpose: typing a space in
 * a field would also start playing, Delete in a field would remove an anchor (Zuri's test, 20.12.2026). There, keys
 * without Mod or Alt stay out of the menu; the window binds them anyway (`commands/binding.ts`), and the help on keys
 * and the buttons still name them. Elsewhere the menu only shows its keys and binds none (`main/window/menu.ts`).
 *
 * @param key As registered: `Space`, `Mod+Shift+Z`.
 */
function showsKeyInMenu(key: string, platform: KeyPlatform): boolean {
  return platform !== "mac" || key.split("+").some((part) => NON_TYPING_MODIFIERS.has(part));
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

/** The menu “Datei”: projects, sessions, collecting and the originals, exporting all sessions, backups. */
function getFileEntries({ toCommandEntry }: MenuEntryMaker): MenuEntry[] {
  return [
    toCommandEntry(PROJECT_COMMANDS.newProject),
    toCommandEntry(PROJECT_COMMANDS.openProject),
    toCommandEntry(PROJECT_COMMANDS.showProjectInFolder),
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
    toCommandEntry(TRANSCRIPTION_COMMANDS.importRecordingTranscript),
    SEPARATOR,
    ...Object.values(EXPORT_COMMANDS).map(toCommandEntry),
    SEPARATOR,
    toCommandEntry(PROJECT_COMMANDS.exportAllSessions),
    toCommandEntry(PROJECT_COMMANDS.checkExportFolder),
    SEPARATOR,
    toCommandEntry(PROJECT_COMMANDS.openBackup),
  ];
}

/**
 * The menu “Bearbeiten”: undo and redo, the clipboard, choosing nothing, removing an anchor, what changes a line in the
 * rooms “Transkription” and “Vorschau”, and the search.
 */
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
    toCommandEntry(TIMELINE_COMMANDS.removeDiaryEntryFrame),
    toCommandEntry(TIMELINE_COMMANDS.leaveTextField),
    SEPARATOR,
    ...getTranscriptionEditEntries(toCommandEntry),
    toCommandEntry(PREVIEW_COMMANDS.editCurrentLine),
    SEPARATOR,
    toCommandEntry(NAV_COMMANDS.search),
    toCommandEntry(TRANSCRIPTION_COMMANDS.focusSearch),
    toCommandEntry(PREVIEW_COMMANDS.focusSearch),
  ];
}

/** What changes something in the room “Transkription”: the line being edited, a note, the order of the context. */
function getTranscriptionEditEntries(toCommandEntry: MenuEntryMaker["toCommandEntry"]): MenuEntry[] {
  return [
    toCommandEntry(TRANSCRIPTION_COMMANDS.finishTranscriptLineEdit),
    toCommandEntry(TRANSCRIPTION_COMMANDS.setTranscriptLineTimeToPosition),
    toCommandEntry(TRANSCRIPTION_COMMANDS.splitTranscriptLine),
    toCommandEntry(TRANSCRIPTION_COMMANDS.leaveTextField),
    toCommandEntry(TRANSCRIPTION_COMMANDS.addNote),
    toCommandEntry(TRANSCRIPTION_COMMANDS.moveContextUp),
    toCommandEntry(TRANSCRIPTION_COMMANDS.moveContextDown),
  ];
}

/**
 * The menu “Ansicht”: the overview and the rooms, the list “Offen”, the tasks of the time axis with the keys of the
 * task “Uhren” and the steps through the points to decide, the scan page of the task “Tagebuch” (paging, zoom,
 * turning, magnifier), playback with the playhead and the zoom of the axis, “Groß ansehen”, the chosen file
 * and a video in the lightbox in “Material”, the commands of the rooms “Transkription” and “Vorschau”, the
 * messages, and the size of the window's content.
 */
function getViewEntries({ toRoleEntry, toCommandEntry }: MenuEntryMaker): MenuEntry[] {
  return [
    toCommandEntry(NAV_COMMANDS.overview),
    ...Object.values(ROOM_COMMANDS).map(toCommandEntry),
    toCommandEntry(NAV_COMMANDS.toggleOpenWorkSheet),
    SEPARATOR,
    toCommandEntry(TIMELINE_COMMANDS.showClocksTask),
    toCommandEntry(TIMELINE_COMMANDS.showDiaryTask),
    toCommandEntry(TIMELINE_COMMANDS.showDecisionsTask),
    toCommandEntry(TIMELINE_COMMANDS.acceptProposal),
    toCommandEntry(TIMELINE_COMMANDS.checkProposal),
    toCommandEntry(TIMELINE_COMMANDS.setAnchor),
    toCommandEntry(TIMELINE_COMMANDS.showNextDecisionPoint),
    toCommandEntry(TIMELINE_COMMANDS.showPreviousDecisionPoint),
    toCommandEntry(TIMELINE_COMMANDS.recordDecision),
    SEPARATOR,
    toCommandEntry(TIMELINE_COMMANDS.showPreviousScanPage),
    toCommandEntry(TIMELINE_COMMANDS.showNextScanPage),
    toCommandEntry(TIMELINE_COMMANDS.zoomScanPageIn),
    toCommandEntry(TIMELINE_COMMANDS.zoomScanPageOut),
    toCommandEntry(TIMELINE_COMMANDS.resetScanPageZoom),
    toCommandEntry(TIMELINE_COMMANDS.rotateScanPage),
    toCommandEntry(TIMELINE_COMMANDS.toggleScanPageMagnifier),
    toCommandEntry(TIMELINE_COMMANDS.leaveScanPageMagnifier),
    SEPARATOR,
    toCommandEntry(TIMELINE_COMMANDS.togglePlayback),
    toCommandEntry(TIMELINE_COMMANDS.skipBack),
    toCommandEntry(TIMELINE_COMMANDS.skipForward),
    toCommandEntry(TIMELINE_COMMANDS.skipFarBack),
    toCommandEntry(TIMELINE_COMMANDS.skipFarForward),
    toCommandEntry(TIMELINE_COMMANDS.skipFiveSecondsBack),
    toCommandEntry(TIMELINE_COMMANDS.skipFiveSecondsForward),
    toCommandEntry(TIMELINE_COMMANDS.focusPlaybackTime),
    toCommandEntry(TIMELINE_COMMANDS.zoomIn),
    toCommandEntry(TIMELINE_COMMANDS.zoomOut),
    toCommandEntry(TIMELINE_COMMANDS.closeFileInspector),
    toCommandEntry(TIMELINE_COMMANDS.openFileLightbox),
    SEPARATOR,
    ...getMaterialViewEntries(toCommandEntry),
    SEPARATOR,
    ...getTranscriptionViewEntries(toCommandEntry),
    SEPARATOR,
    ...getPreviewViewEntries(toCommandEntry),
    SEPARATOR,
    toCommandEntry(NAV_COMMANDS.messages),
    SEPARATOR,
    toRoleEntry("zoomIn"),
    toRoleEntry("zoomOut"),
    toRoleEntry("resetZoom"),
    toRoleEntry("togglefullscreen"),
  ];
}

/** Playback and the ways through lines, diary entries and photos in the room “Transkription”. */
function getTranscriptionViewEntries(toCommandEntry: MenuEntryMaker["toCommandEntry"]): MenuEntry[] {
  return [
    toCommandEntry(TRANSCRIPTION_COMMANDS.togglePlayback),
    toCommandEntry(TRANSCRIPTION_COMMANDS.skipBack),
    toCommandEntry(TRANSCRIPTION_COMMANDS.skipForward),
    toCommandEntry(TRANSCRIPTION_COMMANDS.slowDown),
    toCommandEntry(TRANSCRIPTION_COMMANDS.speedUp),
    toCommandEntry(TRANSCRIPTION_COMMANDS.showPreviousTranscriptLine),
    toCommandEntry(TRANSCRIPTION_COMMANDS.showNextTranscriptLine),
    toCommandEntry(TRANSCRIPTION_COMMANDS.showPreviousDiaryEntry),
    toCommandEntry(TRANSCRIPTION_COMMANDS.showNextDiaryEntry),
    toCommandEntry(TRANSCRIPTION_COMMANDS.showFollowingDiaryEntry),
    toCommandEntry(TRANSCRIPTION_COMMANDS.showPreviousPhotoSubject),
    toCommandEntry(TRANSCRIPTION_COMMANDS.showNextPhotoSubject),
    toCommandEntry(TRANSCRIPTION_COMMANDS.openPictureLightbox),
  ];
}

/** In the room “Material”: opening the chosen file in the lightbox, and the playback of a video in the lightbox. */
function getMaterialViewEntries(toCommandEntry: MenuEntryMaker["toCommandEntry"]): MenuEntry[] {
  return [
    toCommandEntry(MATERIAL_COMMANDS.openFileLightbox),
    toCommandEntry(MATERIAL_COMMANDS.toggleVideoLightboxPlayback),
    toCommandEntry(MATERIAL_COMMANDS.skipVideoLightboxBack),
    toCommandEntry(MATERIAL_COMMANDS.skipVideoLightboxForward),
  ];
}

/**
 * Playback, the ways through the session transcript, the device tracks and what the room “Vorschau” shows. They act on
 * the embedded viewer, which has the controls for them. The digits for single tracks (`isOneOfKeySeries`) have no
 * entries: “Solo” and “Stumm” stand for them.
 */
function getPreviewViewEntries(toCommandEntry: MenuEntryMaker["toCommandEntry"]): MenuEntry[] {
  return [
    toCommandEntry(PREVIEW_COMMANDS.togglePlayback),
    toCommandEntry(PREVIEW_COMMANDS.skipBack),
    toCommandEntry(PREVIEW_COMMANDS.skipForward),
    toCommandEntry(PREVIEW_COMMANDS.skipFarBack),
    toCommandEntry(PREVIEW_COMMANDS.skipFarForward),
    toCommandEntry(PREVIEW_COMMANDS.slowDown),
    toCommandEntry(PREVIEW_COMMANDS.speedUp),
    toCommandEntry(PREVIEW_COMMANDS.showPreviousLine),
    toCommandEntry(PREVIEW_COMMANDS.showNextLine),
    toCommandEntry(PREVIEW_COMMANDS.showPreviousEpisode),
    toCommandEntry(PREVIEW_COMMANDS.showNextEpisode),
    toCommandEntry(PREVIEW_COMMANDS.focusPlainTime),
    toCommandEntry(PREVIEW_COMMANDS.toggleFollowing),
    toCommandEntry(PREVIEW_COMMANDS.soloTrack),
    toCommandEntry(PREVIEW_COMMANDS.muteTrack),
    toCommandEntry(PREVIEW_COMMANDS.toggleContext),
    toCommandEntry(PREVIEW_COMMANDS.hideContext),
    toCommandEntry(PREVIEW_COMMANDS.zoomIn),
    toCommandEntry(PREVIEW_COMMANDS.zoomOut),
    toCommandEntry(PREVIEW_COMMANDS.toggleFullscreen),
    toCommandEntry(PREVIEW_COMMANDS.switchMontageMode),
    toCommandEntry(PREVIEW_COMMANDS.showKeySheet),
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

/**
 * The element that really holds the focus: for a frame of the app's own pages (the embedded viewer of the room
 * “Vorschau”) the focused element inside it, since the app's document only names the frame itself.
 */
function findFocusedInFrames(focused: Element | null): Element | null {
  let innermost = focused;
  while (innermost?.localName === "iframe") {
    const frameDocument = (innermost as HTMLIFrameElement).contentDocument;
    if (!frameDocument) break;
    innermost = frameDocument.activeElement;
  }
  return innermost;
}
