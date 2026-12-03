/** Shape of the error texts; the texts themselves live in `texts.ts` and `texts/`. */
import type { MessageDescriptor } from "@lingui/core";

/** Text for an error, not yet resolved into a language. */
export interface ErrorText {
  /** What is wrong, in one sentence. */
  title: MessageDescriptor;
  /** What can be done. Missing if the first sentence already says it. */
  hint?: MessageDescriptor;
}

/** Texts for a group of codes; errors with values get them as a function. */
export type ErrorTexts<E> = { readonly [C in keyof E]: ErrorText | ((params: E[C]) => ErrorText) };
