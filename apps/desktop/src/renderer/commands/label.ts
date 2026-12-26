/**
 * Label of a key for button, tooltip and the “Alle Tasten” (all keys) sheet: in the UI language (“Strg” or “Ctrl”),
 * with the Mac's symbols and with the character that is at this place on the person's keyboard.
 */
import type { I18n, MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { getKeyParts, type LayoutMap } from "./binding.ts";
import { KEY_JOINER, type KeyPlatform } from "./define.ts";

/** Key names that differ per language; everything else (letters, symbols, F keys) stays as it is. */
const NAMES: Record<string, MessageDescriptor> = {
  // lingui-set comment="Name of a key as printed on the keyboard"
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
  "⇥": msg`Tab`,
  // lingui-reset
};

/** The hyphen a key types, written as the minus sign it stands for beside `+`. */
const MINUS_SIGN_BY_HYPHEN: Readonly<Record<string, string>> = { "-": "−" };

/** `Strg+Umschalt+Z`, on the Mac `⇧⌘Z`: the keys as one text, such as for the application menu. */
export function formatKeyLabel(key: string, platform: KeyPlatform, layout: LayoutMap, i18n: I18n): string {
  return getKeyLabelParts(key, platform, layout, i18n).join(KEY_JOINER[platform]);
}

/** The keys of a shortcut one by one, each as printed on its key: `["Strg", "Umschalt", "Z"]`, on the Mac `["⇧", "⌘", "Z"]`. */
export function getKeyLabelParts(key: string, platform: KeyPlatform, layout: LayoutMap, i18n: I18n): string[] {
  return getKeyParts(key, platform, layout).map((part) => {
    const name = NAMES[part];
    if (name) return i18n._(name);
    return part.length === 1 ? (MINUS_SIGN_BY_HYPHEN[part] ?? part.toUpperCase()) : part;
  });
}
