/** Door of the `commands` module: register commands, attach handlers, bind keys. See `README.md`. */
export { toAccelerator } from "./accelerator.ts";
export { attachHandler, runCommand } from "./active.ts";
export { bindKeys, getCurrentPlatform, OWN_ARROW_KEYS_PROPS } from "./binding.ts";
export {
  canScopesOverlap,
  defineCommands,
  findConflicts,
  findKeyProblem,
  getBoundKeysOn,
  getKeysOn,
  type Command,
  type CommandScope,
  type IntendedKeySharing,
  type KeyPlatform,
} from "./define.ts";
export { SESSION_DETAILS_COMMANDS } from "./session-details.ts";
export { getDialogCommandsProps } from "./dialogCommands.ts";
export { HELP_COMMANDS } from "./help.ts";
export { formatKeyLabel } from "./label.ts";
export { getShowInFolderLabel, getShowProjectInFolderLabel } from "./showInFolderLabel.ts";
export type { KeySheetRow, KeySheetSectionInput, RoomKeySheetInput } from "./sheet.ts";
export { useCommand, useActiveIds, useCommandInfo, useKeyLabelParts, useKeyLabels } from "./useCommand.ts";
export { isEscapeBlocked, isOverlayOpen, OWN_ESCAPE_PROPS } from "./overlays.ts";
export { useEscapeCommand } from "./useEscapeCommand.ts";
export { useLeaveTextFieldCommand } from "./useLeaveTextFieldCommand.ts";
