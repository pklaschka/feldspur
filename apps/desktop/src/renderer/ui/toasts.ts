/**
 * The messages that follow an action (“3 Dateien entfernt”) and wait at the lower edge: who shows one, calls
 * `showToast`; `ToastRegion` draws what is listed here. Kept outside React so a handler anywhere can show a message
 * without passing anything through the tree.
 */

/** A message after an action. */
export interface ToastInput {
  /** A first sentence that is set bold: what happened. The message reads `lead`, then `text`. */
  lead?: string;
  /** One sentence that says what happened, or what followed from it when `lead` says what happened. */
  text: string;
  /** One way to take it back or look at it. It must also exist elsewhere (“Rückgängig” has its key and menu entry). */
  action?: { label: string; run: () => void };
  /** A second, lesser way on, next to `action`: “Zeigen” leads to the place the message is about. */
  secondary?: { label: string; run: () => void };
  /** Stays until closed. Without it the message goes after a while, unless pointer or focus rest on it. */
  persistent?: boolean;
}

/** A message in the list, with the number it is closed by. */
export interface ToastEntry extends ToastInput {
  id: number;
}

/** More than this many at once nobody reads; the oldest gives way. */
const MOST = 3;

let entries: readonly ToastEntry[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

function set(next: readonly ToastEntry[]) {
  entries = next;
  for (const listener of listeners) listener();
}

/** Shows a message; the returned function takes it away again. */
export function showToast(input: ToastInput): () => void {
  const id = nextId++;
  set([...entries, { ...input, id }].slice(-MOST));
  return () => dismissToast(id);
}

/** Takes one message away. */
export function dismissToast(id: number): void {
  if (entries.some((entry) => entry.id === id)) set(entries.filter((entry) => entry.id !== id));
}

/** For `useSyncExternalStore`: the messages currently listed. */
export const getCurrentToasts = (): readonly ToastEntry[] => entries;

/** For `useSyncExternalStore`: tells `listener` about every change. */
export function subscribeToasts(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
