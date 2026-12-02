/**
 * Welche Befehle gerade gelten. Ein Befehl gilt, solange eine offene Komponente ihm eine Handlung angehängt hat
 * (`useCommand.ts`); Knöpfe, Tasten und später das Menü führen ihn über `runCommand` aus und lesen hier, ob er
 * gerade zu haben ist. Ohne React, damit auch Code außerhalb von Komponenten (Tastenbindung, Tests) mitliest.
 */
import type { Command } from "./define.ts";

type Handler = () => void;

const handlers = new Map<string, Handler[]>();
const listeners = new Set<() => void>();

function changed(): void {
  for (const listener of listeners) listener();
}

/**
 * Hängt einem Befehl eine Handlung an und gibt die Funktion zum Abhängen zurück. Hängen zwei Komponenten an
 * denselben Befehl an, gilt die zuletzt angehängte (etwa ein Blatt über dem Raum), bis sie wieder abhängt.
 */
export function attachHandler(command: Command, handler: Handler): () => void {
  handlers.set(command.id, [...(handlers.get(command.id) ?? []), handler]);
  changed();
  return () => {
    const rest = (handlers.get(command.id) ?? []).filter((h) => h !== handler);
    if (rest.length) handlers.set(command.id, rest);
    else handlers.delete(command.id);
    changed();
  };
}

/** Ob der Befehl gerade gilt. */
export function isActive(command: Command): boolean {
  return handlers.has(command.id);
}

/** Führt den Befehl aus, wenn er gerade gilt, und sagt, ob er galt. */
export function runCommand(command: Command): boolean {
  const handler = handlers.get(command.id)?.at(-1);
  handler?.();
  return handler !== undefined;
}

/** Meldet jede Änderung an den geltenden Befehlen; Form für `useSyncExternalStore`. */
export function subscribeActive(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
