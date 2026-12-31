/**
 * The texts the main process shows in the operating system's own windows, in the UI's language: the UI sends them
 * (`setNativeTexts`) when it starts and when its language changes; the keys are in `shared/native-texts.ts`.
 */
import type { NativeTextKey, NativeTexts } from "../../shared/native-texts.ts";

/** The texts the UI sent last; empty until it has sent any. */
let nativeTexts: Partial<NativeTexts> = {};
/** Called after new texts arrived, for what words itself only once (the about panel). */
let onNativeTextsChanged = () => {};

/** Takes over the texts the UI sent. */
export function setNativeTexts(texts: NativeTexts): void {
  nativeTexts = texts;
  onNativeTextsChanged();
}

/**
 * A text for a window of the operating system.
 *
 * @param values Filled into `{name}` placeholders the text keeps for the main process (such as `{label}`).
 * @returns The text in the UI's language; empty before the UI has sent its texts, which leaves the system's default
 *   (a dialog opens only when the UI asks for it, so after the texts arrived).
 */
export function getNativeText(key: NativeTextKey, values: Record<string, string> = {}): string {
  const text = nativeTexts[key] ?? "";
  return text.replaceAll(/\{(\w+)\}/g, (placeholder, name: string) => values[name] ?? placeholder);
}

/** Runs `listener` whenever new texts arrived; one listener, the last one set. */
export function setNativeTextsListener(listener: () => void): void {
  onNativeTextsChanged = listener;
}
