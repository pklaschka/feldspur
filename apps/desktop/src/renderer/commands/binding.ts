/**
 * Bindet die Tasten der Befehle ans Fenster und beschriftet sie. Die einzige Datei, die TanStack Hotkeys kennt
 * (Lint: `feldspur/library-homes`); die Bibliothek ist noch eine Vorabversion und soll sich an dieser einen Stelle
 * austauschen lassen. Sie wertet Zeichen und Lage aus, fällt bei Layouts ohne lateinische Buchstaben auf die
 * US-Lage zurück und löst während einer Eingabe mit Tottaste oder Eingabemethode (IME) nichts aus.
 */
import {
  detectPlatform,
  formatForAria,
  formatForDisplay,
  getHotkeyManager,
  getKeyboardLayoutStore,
  loadKeyboardLayout,
  type RegisterableHotkey,
} from "@tanstack/hotkeys";
import { isActive, runCommand } from "./active.ts";
import { keysOn, type Command, type KeyPlatform } from "./define.ts";

/** Das System, auf dem die App läuft; bestimmt, was `Mod` bedeutet und wie Tasten heißen. */
export function currentPlatform(): KeyPlatform {
  return detectPlatform() === "mac" ? "mac" : detectPlatform() === "windows" ? "windows" : "linux";
}

/**
 * Bindet alle Tasten der Befehle ans Fenster und gibt die Funktion zum Lösen zurück. Gebunden wird jeder
 * angemeldete Befehl, auch wenn er gerade nicht gilt: Dann greift die Bindung nicht, und die Taste bleibt beim
 * Browser. Die Anmeldung in `define.ts` schließt Überschneidungen aus.
 */
export function bindKeys(commands: readonly Command[], platform: KeyPlatform = currentPlatform()): () => void {
  const manager = getHotkeyManager();
  const handles = commands.flatMap((command) =>
    keysOn(command, platform).map((key) =>
      manager.register(key as RegisterableHotkey, () => void runCommand(command), {
        platform,
        enabled: () => isActive(command),
        ignoreInputs: command.inInputs ? false : "auto",
      }),
    ),
  );
  return () => {
    for (const handle of handles) handle.unregister();
  };
}

/** Beschriftung des Systemlayouts (Taste nach Lage zu Zeichen), `null` solange sie nicht geladen ist. */
export type LayoutMap = ReadonlyMap<string, string> | null;

/** Lädt das Layout des Systems und meldet Wechsel; Form für `useSyncExternalStore`. */
export function subscribeLayout(listener: () => void): () => void {
  const stop = loadKeyboardLayout();
  const subscription = getKeyboardLayoutStore().subscribe(listener);
  return () => {
    subscription.unsubscribe();
    stop();
  };
}

/** Das Tastaturlayout, wie es der Browser gerade meldet (Lage der Taste zu Zeichen). */
export function currentLayout(): LayoutMap {
  return getKeyboardLayoutStore().state;
}

/**
 * Die Tasten eines Kürzels einzeln, so wie sie auf der Tastatur der Person stehen: `["Ctrl", "Shift", "Z"]`, auf
 * dem Mac mit Symbolen. Zusatztasten kommen in der Schreibweise der Bibliothek zurück; `label.ts` übersetzt sie.
 */
export function keyParts(key: string, platform: KeyPlatform, layout: LayoutMap): string[] {
  return formatForDisplay(key as RegisterableHotkey, {
    platform,
    parts: true,
    ...(layout ? { layoutMap: layout } : {}),
  }) as string[];
}

/** Wert für `aria-keyshortcuts`. */
export function ariaKeys(key: string, platform: KeyPlatform, layout: LayoutMap): string | undefined {
  return formatForAria(key as RegisterableHotkey, { platform, ...(layout ? { layoutMap: layout } : {}) });
}
