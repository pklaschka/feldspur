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
 * Legt fest, was ein Befehl tut, solange diese Komponente offen ist.
 *
 * `useCommand` führt nichts aus. Es hinterlegt `handler` beim Befehl, und ausgeführt wird `handler` erst, wenn
 * jemand den Befehl auslöst: mit seiner Taste (die Tastenbindung aus `bindKeys` ruft dann `runCommand`) oder mit
 * einem Knopf, der `info.run` aus `useCommandInfo` aufruft. Beide Wege landen bei derselben Funktion, nämlich bei
 * `handler` aus der zuletzt geöffneten Komponente, die den Befehl gerade belegt.
 *
 * Ohne hinterlegte Funktion gilt der Befehl nicht: Die Taste bleibt beim Browser, und `info.active` ist falsch.
 * Das passiert, wenn die Komponente geschlossen wird oder `enabled` falsch ist. `handler` darf sich bei jedem
 * Zeichnen ändern (neue Werte im Abschluss); ausgeführt wird immer die neueste Fassung.
 *
 * @param command Der angemeldete Befehl (aus `defineCommands`).
 * @param handler Was beim Auslösen passiert. Wird nicht beim Zeichnen aufgerufen, nur beim Auslösen.
 * @param enabled Falsch, solange der Befehl hier nicht gelten soll (etwa am Ende eines Bereichs).
 *
 * @example
 * ```tsx
 * // rooms/timeline/commands.ts: den Befehl einmal anmelden, mit Name und Taste
 * export const TIMELINE_COMMANDS = defineCommands("rooms/timeline", {
 *   zoomIn: { label: msg`Hineinzoomen`, keys: ["Mod+[Equal]"] }, // Satzzeichen nur als Lage (README)
 * });
 *
 * // rooms/timeline/Room.tsx
 * function TimelineRoom() {
 *   const [zoom, setZoom] = useState(1);
 *
 *   // Das tut „Hineinzoomen“, solange dieser Raum offen ist, und nur bis Stufe 64.
 *   const zoomIn = () => setZoom(zoom * 2);
 *   useCommand(TIMELINE_COMMANDS.zoomIn, zoomIn, zoom < 64);
 *
 *   // Der Knopf ruft nicht `zoomIn` direkt, sondern `info.run`: So machen Knopf und Taste garantiert dasselbe,
 *   // und der Knopf ist ausgegraut, wenn der Befehl nicht gilt.
 *   const info = useCommandInfo(TIMELINE_COMMANDS.zoomIn);
 *   return (
 *     <button onClick={info.run} disabled={!info.active} aria-keyshortcuts={info.ariaKeys} title={info.keys}>
 *       {info.label}
 *     </button>
 *   );
 * }
 * // Strg + Plus-Taste oder ein Klick auf den Knopf: beides ruft `zoomIn`.
 * ```
 */
export function useCommand(command: Command, handler: () => void, enabled = true): void {
  // Immer die neueste Fassung von `handler`, ohne den Befehl bei jedem Zeichnen neu zu belegen.
  const run = useEffectEvent(handler);
  // Beim Öffnen (und wenn `enabled` wahr wird) hinterlegen, beim Schließen wieder entfernen.
  useEffect(() => {
    if (!enabled) return;
    return attachHandler(command, () => run());
  }, [command, enabled]);
}

/** Was ein Knopf oder Menüeintrag von seinem Befehl zeigt: Name und Taste in der Sprache der Oberfläche. */
export interface CommandInfo {
  /** Übersetzter Name. */
  label: string;
  /** Beschriftung der Taste, `undefined` für Befehle ohne Taste. */
  keys: string | undefined;
  /** Wert für `aria-keyshortcuts`. */
  ariaKeys: string | undefined;
  /** Ob der Befehl gerade gilt; ein Knopf ist sonst ausgegraut. */
  active: boolean;
  /** Löst den Befehl aus wie seine Taste: ruft die mit `useCommand` hinterlegte Funktion; ohne sie geschieht nichts. */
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
