/** Door of the `commands` module: register commands, attach handlers, bind keys. See `README.md`. */
export { acceleratorOf } from "./accelerator.ts";
export { attachHandler, runCommand } from "./active.ts";
export { bindKeys, currentPlatform } from "./binding.ts";
export { defineCommands, findConflicts, keyProblem, keysOn, type Command, type KeyPlatform } from "./define.ts";
export { keyLabel } from "./label.ts";
export { useCommand, useActiveIds, useCommandInfo, useKeyLabels } from "./useCommand.ts";
