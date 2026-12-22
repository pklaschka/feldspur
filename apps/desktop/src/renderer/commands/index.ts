/** Door of the `commands` module: register commands, attach handlers, bind keys. See `README.md`. */
export { toAccelerator } from "./accelerator.ts";
export { attachHandler, runCommand } from "./active.ts";
export { bindKeys, getCurrentPlatform } from "./binding.ts";
export { defineCommands, findConflicts, findKeyProblem, getKeysOn, type Command, type KeyPlatform } from "./define.ts";
export { HELP_COMMANDS } from "./help.ts";
export { formatKeyLabel } from "./label.ts";
export { useCommand, useActiveIds, useCommandInfo, useKeyLabels } from "./useCommand.ts";
export { isOverlayOpen } from "./overlays.ts";
export { useEscapeCommand } from "./useEscapeCommand.ts";
