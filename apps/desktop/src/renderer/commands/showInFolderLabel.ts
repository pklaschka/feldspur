/**
 * What showing a file in the system's file manager is called: one name for the whole app, by the operating system. It
 * is here because every module that names files may import `commands`, and because the name depends on the system as
 * the keys do.
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { getCurrentPlatform } from "./binding.ts";
import type { KeyPlatform } from "./define.ts";

/** The name by operating system: each calls its file manager something else. */
const SHOW_IN_FOLDER_LABELS = {
  // lingui-set comment="Button and menu entry at a file or folder: opens the system's file manager with the file marked; this is the name on one operating system. Name the file manager as the system itself does (“Show in Finder”, “Show in File Explorer”)"
  mac: msg`Im Finder zeigen`,
  windows: msg`Im Explorer zeigen`,
  linux: msg`Im Dateimanager zeigen`,
  // lingui-reset
} as const satisfies Record<KeyPlatform, MessageDescriptor>;

/** The name of the command for the open project, by operating system; it says “Projektdatei”, as no menu names the file. */
const SHOW_PROJECT_IN_FOLDER_LABELS = {
  // lingui-set comment="Command and menu entry: opens the system's file manager with the file of the open project marked; this is the name on one operating system. Name the file manager as in “Im Finder zeigen”"
  mac: msg`Projektdatei im Finder zeigen`,
  windows: msg`Projektdatei im Explorer zeigen`,
  linux: msg`Projektdatei im Dateimanager zeigen`,
  // lingui-reset
} as const satisfies Record<KeyPlatform, MessageDescriptor>;

/**
 * The name of every button and menu entry that shows a file or folder in the system's file manager.
 *
 * @example
 * // On the Mac
 * i18n._(getShowInFolderLabel()); // “Im Finder zeigen”
 * // On Windows
 * i18n._(getShowInFolderLabel()); // “Im Explorer zeigen”
 * // On Linux
 * i18n._(getShowInFolderLabel()); // “Im Dateimanager zeigen”
 */
export function getShowInFolderLabel(): MessageDescriptor {
  return SHOW_IN_FOLDER_LABELS[getCurrentPlatform()];
}

/**
 * The name of the command that shows the file of the open project. In the project menu and the menu “Datei” nothing
 * else says which file is meant.
 *
 * @example
 * // On the Mac
 * i18n._(getShowProjectInFolderLabel()); // “Projektdatei im Finder zeigen”
 * // On Windows
 * i18n._(getShowProjectInFolderLabel()); // “Projektdatei im Explorer zeigen”
 * // On Linux
 * i18n._(getShowProjectInFolderLabel()); // “Projektdatei im Dateimanager zeigen”
 */
export function getShowProjectInFolderLabel(): MessageDescriptor {
  return SHOW_PROJECT_IN_FOLDER_LABELS[getCurrentPlatform()];
}
