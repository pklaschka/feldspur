/**
 * A command's key in the notation of the operating system's menu (Electron calls it an accelerator), so the
 * application menu can show the same key the window binds.
 */

/** Keys given by position (`KeyboardEvent.code`) that are no letter or digit, as the menu writes them. */
const PUNCTUATION: Readonly<Record<string, string>> = {
  Comma: ",",
  Period: ".",
  Semicolon: ";",
  Quote: "'",
  Slash: "/",
  Minus: "-",
  Equal: "=",
  Backquote: "`",
};

/** Named keys the menu calls differently. */
const NAMED: Readonly<Record<string, string>> = {
  Escape: "Esc",
  ArrowUp: "Up",
  ArrowDown: "Down",
  ArrowLeft: "Left",
  ArrowRight: "Right",
};

/**
 * Translates a key from a command's registration into the menu's notation.
 *
 * @param key As registered: `Mod+Shift+Z` (a character) or `Mod+[Digit1]` (a position).
 * @returns Such as `CmdOrCtrl+Shift+Z` or `CmdOrCtrl+1`. A position is shown with the character of the US layout;
 *   the menu cannot ask the keyboard layout.
 */
export function acceleratorOf(key: string): string {
  const parts = key.split("+");
  const last = parts.pop() ?? "";
  const position = /^\[(?:Key|Digit)?(.+)\]$/.exec(last)?.[1];
  const name = position ? (PUNCTUATION[position] ?? position) : (NAMED[last] ?? last);
  return [...parts.map((part) => (part === "Mod" ? "CmdOrCtrl" : part)), name].join("+");
}
