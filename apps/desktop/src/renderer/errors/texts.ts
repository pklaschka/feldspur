/**
 * What people using the app read about an error: per code one sentence on what is wrong (`title`) and, if needed, one
 * on what can be done (`hint`). The codes come from the modules' registrations (`defineErrors`,
 * `packages/core/src/errors.ts`); the list of all of them is in `apps/desktop/src/shared/error-codes.ts`.
 *
 * If a code is missing here or a text names a value the error does not have, the UI does not compile. That no
 * registration is missing from the list is checked by `apps/desktop/test/error-texts.test.ts`.
 *
 * The texts are split by origin in `texts/`. Rules for wording: `README.md` next to it.
 */
import { msg } from "@lingui/core/macro";
import { UNEXPECTED } from "@feldspur/core/errors";
import type { AllErrors } from "../../shared/error-codes.ts";
import { CORE_TEXTS } from "./texts/core.ts";
import { MAIN_TEXTS } from "./texts/main.ts";
import { MEDIA_TEXTS } from "./texts/media.ts";
import type { ErrorText, ErrorTexts } from "./types.ts";

/** For everything unexpected and for codes this version of the UI does not know. */
const UNEXPECTED_TEXT: ErrorText = {
  title: msg`Das hat nicht geklappt, und Feldspur hat nicht damit gerechnet.`,
  hint: msg`Versuch es noch einmal. Passiert es wieder, hilft uns ein Hinweis mit den Einzelheiten unten.`,
};

const TEXTS: ErrorTexts<AllErrors> = { ...CORE_TEXTS, ...MEDIA_TEXTS, ...MAIN_TEXTS };

/** Codes with their own text; for the test that compares them with the registrations. */
export const TEXT_CODES: readonly string[] = Object.keys(TEXTS);

/** Text for a code with its values. */
export function getErrorText(code: string, params: Record<string, string | number>): ErrorText {
  if (code === UNEXPECTED || !Object.hasOwn(TEXTS, code)) return UNEXPECTED_TEXT;
  const text = (TEXTS as Record<string, ErrorText | ((values: never) => ErrorText)>)[code]!;
  return typeof text === "function" ? text(params as never) : text;
}
