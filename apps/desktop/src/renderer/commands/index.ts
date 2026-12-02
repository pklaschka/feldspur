/** Tür des Moduls `commands`: Befehle anmelden, Handlungen anhängen, Tasten binden. Siehe `README.md`. */
export { attachHandler, runCommand } from "./active.ts";
export { bindKeys } from "./binding.ts";
export { defineCommands, findConflicts, keyProblem, keysOn, type Command, type KeyPlatform } from "./define.ts";
export { keyLabel } from "./label.ts";
export { useCommand, useCommandInfo } from "./useCommand.ts";
