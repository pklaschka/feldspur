/**
 * Which commands currently apply. A command applies as long as an open component has attached a handler to it
 * (`useCommand.ts`); buttons, keys and later the menu run it via `runCommand` and read here whether it is currently
 * available. Without React, so code outside components (key binding, tests) can read along.
 */
import type { Command } from "./define.ts";

type CommandHandler = () => void;

const handlers = new Map<string, CommandHandler[]>();
const listeners = new Set<() => void>();

/**
 * Attaches a handler to a command and returns the function for detaching it. If two components attach to the same
 * command, the one attached last applies (such as a sheet above the room) until it detaches again.
 */
export function attachHandler(command: Command, handler: CommandHandler): () => void {
  handlers.set(command.id, [...(handlers.get(command.id) ?? []), handler]);
  notifyListeners();
  return () => {
    const rest = (handlers.get(command.id) ?? []).filter((attachedHandler) => attachedHandler !== handler);
    if (rest.length) handlers.set(command.id, rest);
    else handlers.delete(command.id);
    notifyListeners();
  };
}

/** Whether the command currently applies. */
export function isActive(command: Command): boolean {
  return handlers.has(command.id);
}

/** Runs the command if it currently applies, and says whether it did. */
export function runCommand(command: Command): boolean {
  const handler = handlers.get(command.id)?.at(-1);
  handler?.();
  return handler !== undefined;
}

/** Reports every change to the applicable commands; shaped for `useSyncExternalStore`. */
export function subscribeActive(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notifyListeners(): void {
  for (const listener of listeners) listener();
}
