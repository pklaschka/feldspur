/**
 * Die beiden Hooks, über die Komponenten mit Befehlen umgehen: `useCommand` hängt die Handlung an, solange die
 * Komponente offen ist, `useCommandInfo` liefert einem Knopf Name, Taste und ob der Befehl gerade gilt.
 */
import { useLingui } from "@lingui/react";
import { useEffect, useEffectEvent, useSyncExternalStore } from "react";
import { attachHandler, isActive, runCommand, subscribeActive } from "./active.ts";
import { ariaKeys, currentLayout, currentPlatform, subscribeLayout } from "./binding.ts";
import { keysOn, type Command } from "./define.ts";
import { keyLabel } from "./label.ts";

/**
 * Hängt dem Befehl eine Handlung an, solange die Komponente offen und `enabled` wahr ist. Die Handlung darf sich
 * bei jedem Zeichnen ändern, es gilt immer die neueste.
 */
export function useCommand(command: Command, handler: () => void, enabled = true): void {
  const run = useEffectEvent(handler);
  useEffect(() => {
    if (!enabled) return;
    return attachHandler(command, () => run());
  }, [command, enabled]);
}

/** Was ein Knopf von seinem Befehl zeigt: Name und Taste in der Sprache der Oberfläche. */
export interface CommandInfo {
  /** Übersetzter Name. */
  label: string;
  /** Beschriftung der Taste, `undefined` für Befehle ohne Taste. */
  keys: string | undefined;
  /** Wert für `aria-keyshortcuts`. */
  ariaKeys: string | undefined;
  /** Ob der Befehl gerade gilt; ein Knopf ist sonst ausgegraut. */
  active: boolean;
  run: () => void;
}

/** Was ein Knopf oder Menüeintrag über einen Befehl wissen muss. */
export function useCommandInfo(command: Command): CommandInfo {
  const { i18n } = useLingui();
  const active = useSyncExternalStore(subscribeActive, () => isActive(command));
  const layout = useSyncExternalStore(subscribeLayout, currentLayout);
  const platform = currentPlatform();
  const key = keysOn(command, platform)[0];
  return {
    label: i18n._(command.label),
    keys: key ? keyLabel(key, platform, layout, i18n) : undefined,
    ariaKeys: key ? ariaKeys(key, platform, layout) : undefined,
    active,
    run: () => void runCommand(command),
  };
}
