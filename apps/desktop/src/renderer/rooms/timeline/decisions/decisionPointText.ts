/**
 * Words the list of decision points and the sidebar of a conflict share.
 */
import { toPlainTimeString, type PlainDateTimeMs } from "@feldspur/core/time";

/** A time of day with seconds, as the evidence of a decision point names it: “10:24:12”. */
export function toPlainTimeStringWithSeconds(plainDateTimeMs: PlainDateTimeMs): string {
  return toPlainTimeString(plainDateTimeMs, { smallestUnit: "second" });
}
