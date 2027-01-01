/**
 * What showing a file in the system's file manager is called: one name for the whole app, by the operating system. It is
 * here because every module that names files may import `commands`, and because the name depends on the system as the keys
 * do.
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { getCurrentPlatform } from "./binding.ts";
import type { KeyPlatform } from "./define.ts";

/** The name by operating system: each calls its file manager something else. */
const SHOW_IN_FOLDER_LABELS = {
  // lingui-set comment="Button and menu entry at a file or folder: opens the system's file manager with the file marked; this is the name on one operating system. Use the words the system itself uses (“Reveal in Finder”, “Show in Explorer”)"
  mac: msg`Im Finder zeigen`,
  windows: msg`Im Explorer zeigen`,
  linux: msg`Im Dateimanager zeigen`,
  // lingui-reset
} as const satisfies Record<KeyPlatform, MessageDescriptor>;

/**
 * The name of every button and menu entry that shows a file or folder in the system's file manager.
 *
 * @example
 * i18n._(getShowInFolderLabel()); // “Im Finder zeigen” on the Mac
 * i18n._(getShowInFolderLabel()); // “Im Explorer zeigen” on Windows
 * i18n._(getShowInFolderLabel()); // “Im Dateimanager zeigen” on Linux
 */
export function getShowInFolderLabel(): MessageDescriptor {
  return SHOW_IN_FOLDER_LABELS[getCurrentPlatform()];
}
