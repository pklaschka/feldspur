/**
 * Beschriftung einer Taste für Knopf, Tooltip und das Blatt „Alle Tasten“: in der Sprache der Oberfläche („Strg“
 * oder „Ctrl“), mit den Symbolen des Mac und mit dem Zeichen, das auf der Tastatur der Person an dieser Stelle
 * steht.
 */
import type { I18n, MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { keyParts, type LayoutMap } from "./binding.ts";
import type { KeyPlatform } from "./define.ts";

/** Tastennamen, die je Sprache anders heißen; alles andere (Buchstaben, Symbole, F-Tasten) bleibt, wie es ist. */
const NAMES: Record<string, MessageDescriptor> = {
  // lingui-set comment="Name einer Taste, wie er auf der Tastatur steht"
  Ctrl: msg`Strg`,
  Shift: msg`Umschalt`,
  Esc: msg`Esc`,
  Del: msg`Entf`,
  Delete: msg`Entf`,
  Home: msg`Pos1`,
  End: msg`Ende`,
  PageUp: msg`Bild auf`,
  PageDown: msg`Bild ab`,
  "␣": msg`Leertaste`,
  // lingui-reset
};

/** `Strg+Umschalt+Z`, auf dem Mac `⇧⌘Z`. */
export function keyLabel(key: string, platform: KeyPlatform, layout: LayoutMap, i18n: I18n): string {
  const parts = keyParts(key, platform, layout).map((part) => {
    const name = NAMES[part];
    return name ? i18n._(name) : part.length === 1 ? part.toUpperCase() : part;
  });
  return parts.join(platform === "mac" ? "" : "+");
}
