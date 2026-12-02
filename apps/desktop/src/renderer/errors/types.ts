/** Form der Texte zu Fehlern; die Texte selbst stehen in `texts.ts` und `texts/`. */
import type { MessageDescriptor } from "@lingui/core";

/** Text zu einem Fehler, noch nicht in eine Sprache aufgelöst. */
export interface ErrorText {
  /** Was los ist, in einem Satz. */
  title: MessageDescriptor;
  /** Was sich tun lässt. Fehlt, wenn der erste Satz das schon sagt. */
  hint?: MessageDescriptor;
}

/** Texte für eine Gruppe von Kennungen; Fehler mit Werten bekommen sie als Funktion. */
export type ErrorTexts<E> = { readonly [C in keyof E]: ErrorText | ((params: E[C]) => ErrorText) };
