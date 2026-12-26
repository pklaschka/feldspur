/**
 * A command's key in the notation of the operating system's menu (Electron calls it an accelerator), so the
 * application menu can show the same key the window binds.
 */

/** Keys given by position (`KeyboardEvent.code`) that are no letter or digit, as the menu writes them. */
const PUNCTUATION = {
  Comma: ",",
  Period: ".",
  Semicolon: ";",
  Quote: "'",
  Slash: "/",
  Minus: "-",
  Equal: "=",
  Backquote: "`",
} as const satisfies Record<string, string>;

/** Named keys the menu calls differently. */
const NAMED = {
  "+": "Plus",
  Escape: "Esc",
  ArrowUp: "Up",
  ArrowDown: "Down",
  ArrowLeft: "Left",
  ArrowRight: "Right",
} as const satisfies Record<string, string>;

/**
 * Translates a key from a command's registration into the menu's notation.
 *
 * @param key As registered: `Mod+Shift+Z`, `+` (a character) or `Mod+[Digit1]` (a position).
 * @returns Such as `CmdOrCtrl+Shift+Z` or `CmdOrCtrl+1`. A position is shown with the character of the US layout;
 *   the menu cannot ask the keyboard layout.
 */
export function toAccelerator(key: string): string {
  // The sign itself, not two empty parts around it.
  if (key === "+") return NAMED[key];
  const parts = key.split("+");
  const last = parts.pop() ?? "";
  const position = /^\[(?:Key|Digit)?(.+)\]$/.exec(last)?.[1];
  const name = position ? (lookup(PUNCTUATION, position) ?? position) : (lookup(NAMED, last) ?? last);
  return [...parts.map((part) => (part === "Mod" ? "CmdOrCtrl" : part)), name].join("+");
}

/**
 * The entry of a fixed table for a key that may not be in it. `Object.hasOwn`, so a key like `constructor` finds
 * nothing instead of what every object inherits.
 */
function lookup(table: Readonly<Record<string, string>>, key: string): string | undefined {
  return Object.hasOwn(table, key) ? table[key] : undefined;
}
