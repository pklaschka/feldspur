/**
 * Whether a band in the frame reports changes the project file did not take (`core/db/save.changeNotSaved`), with
 * „Erneut versuchen“. `shell` sets it around every page of an open project; `useErrorToast` then leaves such errors to
 * the band, so the same failure is not told twice.
 */
import { createContext } from "react";

/**
 * True inside the frame of an open project, whose band reports changes that were not saved. Outside it (the start
 * page) such an error is shown like any other.
 */
export const UnsavedChangesBandContext = createContext(false);
