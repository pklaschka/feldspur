/**
 * The label for showing a file in the system's file manager: the same across the app, but different for each operating
 * system. It is defined in `commands` because every module that needs it may import from there.
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { getCurrentPlatform } from "./binding.ts";
import type { KeyPlatform } from "./define.ts";

const SHOW_IN_FOLDER_LABELS = {
  // lingui-set comment="Button and menu entry for a file or folder: opens the system's file manager with the file selected; this is the name on one operating system. Name the file manager as the system itself does (“Show in Finder”, “Show in File Explorer”)"
  mac: msg`Im Finder zeigen`,
  windows: msg`Im Explorer zeigen`,
  linux: msg`Im Dateimanager zeigen`,
  // lingui-reset
} as const satisfies Record<KeyPlatform, MessageDescriptor>;

const SHOW_PROJECT_IN_FOLDER_LABELS = {
  // lingui-set comment="Command and menu entry: opens the system's file manager with the file of the open project selected; this is the name on one operating system. Name the file manager as in “Im Finder zeigen”"
  mac: msg`Projektdatei im Finder zeigen`,
  windows: msg`Projektdatei im Explorer zeigen`,
  linux: msg`Projektdatei im Dateimanager zeigen`,
  // lingui-reset
} as const satisfies Record<KeyPlatform, MessageDescriptor>;

/**
 * The label of the buttons and menu entries that show a file or folder in the system's file manager.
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
 * The label of the command that shows the file of the open project. It says “Projektdatei” because nothing else in the
 * project menu or the menu “Datei” says which file is meant.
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
