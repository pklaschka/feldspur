/**
 * The short message for an action that failed: everywhere the same tone and the same line from `formatErrorLine`, so no
 * caller assembles it again.
 */
import { useLingui } from "@lingui/react/macro";
import { showToast } from "../ui/index.ts";
import { formatErrorLine } from "./describe.ts";

/** How the message for a failed action behaves. */
interface ErrorToastOptions {
  /** Stays until closed, for errors that arrive without an action of the person (opening a project from outside). */
  persistent?: boolean;
}

/**
 * Gives the function that shows a caught error as a message (toast) at the upper edge of the page, in the UI language.
 * Meant for `onError` of a mutation and for `catch` in a handler, where there is no place for an `ErrorNote`.
 *
 * @returns `showErrorToast(error)`; `error` is whatever a `catch` or a failed call delivers. It takes nothing else, so
 *   it can stand directly as `onError`.
 */
export function useErrorToast({ persistent = false }: ErrorToastOptions = {}): (error: unknown) => void {
  const { i18n } = useLingui();
  // Depends only on the catalog and `persistent`, so the React Compiler keeps the same function from one render to the
  // next and an effect that lists it runs again only when the language changes.
  return (error) => {
    showToast({ tone: "bad", text: formatErrorLine(error, i18n), persistent });
  };
}
