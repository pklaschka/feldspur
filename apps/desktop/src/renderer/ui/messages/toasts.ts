/**
 * The messages that follow an action (“3 Dateien entfernt”) and wait at the upper edge of the page: who shows one,
 * calls `showToast`; `ToastRegion` draws what is listed here. Kept outside React so a handler anywhere can show a
 * message without passing anything through the tree.
 */
import type { IconName } from "../Icon.tsx";

/** A message after an action. */
export interface ToastInput {
  /** What the message tells; without it, that something was done (`good`). */
  tone?: ToastTone;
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

/**
 * What a message can tell, each with the icon that stands before its sentence, so it is not left to the words alone.
 */
export const TOAST_TONE_ICONS = {
  /** Something was done. */
  good: "check",
  /** Something failed or was not found. */
  bad: "warning",
  /** A hint: nothing happened, and what to do instead. */
  info: "info",
} as const satisfies Record<string, IconName>;

/** What a message tells. */
type ToastTone = keyof typeof TOAST_TONE_ICONS;

/** More than this many at once nobody reads; the oldest gives way. */
const MOST = 3;

const listeners = new Set<() => void>();

let toastEntries: readonly ToastEntry[] = [];
let nextToastId = 1;

/** For `useSyncExternalStore`: tells `listener` about every change. */
export function subscribeToasts(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Shows a message; the returned function takes it away again. */
export function showToast(input: ToastInput): () => void {
  const toastId = nextToastId++;
  setEntries([...toastEntries, { ...input, id: toastId }].slice(-MOST));
  return () => dismissToast(toastId);
}

/** Takes one message away. */
export function dismissToast(toastId: number): void {
  if (toastEntries.some((entry) => entry.id === toastId))
    setEntries(toastEntries.filter((entry) => entry.id !== toastId));
}

/** For `useSyncExternalStore`: the messages currently listed. */
export function getCurrentToasts(): readonly ToastEntry[] {
  return toastEntries;
}

function setEntries(changedEntries: readonly ToastEntry[]) {
  toastEntries = changedEntries;
  for (const listener of listeners) listener();
}
