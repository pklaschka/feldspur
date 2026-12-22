/**
 * The short message for an action that failed: everywhere the same tone and the same line from `formatErrorLine`, so no
 * caller assembles it again.
 */
import { useLingui } from "@lingui/react";
import { findChangeNotSavedValues } from "@feldspur/core/save-failure";
import { use } from "react";
import { showToast, type ToastInput } from "../ui/index.ts";
import { formatErrorLine } from "./describe.ts";
import { UnsavedChangesBandContext } from "./UnsavedChangesBandContext.ts";

/** How the message for a failed action behaves. */
interface ErrorToastOptions {
  /** Stays until closed, for errors that arrive without an action of the person (opening a project from outside). */
  persistent?: boolean;
  /**
   * A first sentence that is set bold and says what failed, where the error alone does not (“… ist nicht
   * gespeichert.”).
   */
  lead?: string;
  /** One way on, such as to the place where what was typed still stands. */
  action?: ToastInput["action"];
}

/**
 * Gives the function that shows a caught error as a message (toast) at the upper edge of the page, in the UI language.
 * Meant for `onError` of a mutation and for `catch` in a handler, where there is no place for an `ErrorNote`. Inside the
 * frame of an open project, a change the project file did not take shows no message: the frame's band reports it,
 * with „Erneut versuchen“ (`UnsavedChangesBandContext`).
 *
 * @returns `showErrorToast(error)`; `error` is whatever a `catch` or a failed call delivers. It takes nothing else, so
 *   it can stand directly as `onError`.
 */
export function useErrorToast(options: ErrorToastOptions = {}): (error: unknown) => void {
  // Not taken apart in the parameter with a default value: the React Compiler leaves such a function out.
  const { lead, action } = options;
  const persistent = options.persistent ?? false;
  const { i18n } = useLingui();
  const isReportedInBand = use(UnsavedChangesBandContext);
  // Depends only on the catalog, the band and the options, so the React Compiler keeps the same function from one
  // render to the next and an effect that lists it runs again only when the language changes.
  return (error) => {
    if (isReportedInBand && findChangeNotSavedValues(error)) return;
    showToast({
      tone: "bad",
      text: formatErrorLine(error, i18n),
      persistent,
      ...(lead && { lead }),
      ...(action && { action }),
    });
  };
}
