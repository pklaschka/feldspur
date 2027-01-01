/**
 * How exactly a time of day was typed that is read or heard in a file itself: “Anker setzen” asks it when the time
 * takes the place of the second point, and the sidebar of a file asks it for a time entered there.
 */
import { type Precision, PRECISION_UNCERTAINTY_MS } from "../../../../shared/api/index.ts";

/**
 * How exactly a time that is read or heard can be typed: per level the choice offers the ± uncertainty in
 * milliseconds, the most exact first. The levels are those of every time typed by hand
 * (`PRECISION_UNCERTAINTY_MS`), without the roughest.
 */
export const OBSERVED_TIME_PRECISION_UNCERTAINTY_MS = {
  /** A clock that shows seconds, or a time said to the second. */
  exact: PRECISION_UNCERTAINTY_MS.exact,
  /** A clock that shows minutes. */
  approx: PRECISION_UNCERTAINTY_MS.approx,
  /** A clock far away or hard to read. */
  near: PRECISION_UNCERTAINTY_MS.near,
} as const satisfies Partial<Record<Precision, number>>;

/** How exactly a time that is read or heard was typed: the keys of `OBSERVED_TIME_PRECISION_UNCERTAINTY_MS`. */
export type ObservedTimePrecision = keyof typeof OBSERVED_TIME_PRECISION_UNCERTAINTY_MS;
