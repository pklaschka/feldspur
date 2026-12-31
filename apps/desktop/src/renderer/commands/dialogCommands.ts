/**
 * Commands whose keys apply within a dialog. While a dialog is open, the keys of all commands wait, since the page
 * behind it is out of reach. A dialog that shows something the room plays (a video in the lightbox) names the commands
 * that act on it with `getDialogCommandsProps`, and only their keys go through.
 */
import type { Command } from "./define.ts";

const DIALOG_COMMAND_IDS_ATTRIBUTE = "data-dialog-command-ids";
/** Between the ids in the attribute; no command id contains it. */
const ID_SEPARATOR = " ";

/**
 * Attributes for a `<dialog>` in which the keys of these commands apply although it is open: all their keys, and in
 * addition their `keysInDialog`. What the commands do stays attached where it is (`useCommand` in the room); without
 * a handler their keys do nothing. `Lightbox` takes the commands as `commandsInLightbox` and sets this itself.
 */
export function getDialogCommandsProps(commands: readonly Command[]) {
  return { [DIALOG_COMMAND_IDS_ATTRIBUTE]: commands.map((command) => command.id).join(ID_SEPARATOR) };
}

/** Whether the keys of the command apply within this dialog (`getDialogCommandsProps`). */
export function hasDialogCommand(dialog: HTMLDialogElement, command: Command): boolean {
  return (dialog.getAttribute(DIALOG_COMMAND_IDS_ATTRIBUTE) ?? "").split(ID_SEPARATOR).includes(command.id);
}

/**
 * The dialogs open right now. Asked through the list of dialogs the browser keeps, not through a selector: one key
 * press asks once per bound key, and a selector walks the whole page each time. With thousands of rows on it (a long
 * transcript) that took longer than a frame per typed character.
 */
export function getOpenDialogs(): HTMLDialogElement[] {
  return [...document.getElementsByTagName("dialog")].filter((dialog) => dialog.open);
}
