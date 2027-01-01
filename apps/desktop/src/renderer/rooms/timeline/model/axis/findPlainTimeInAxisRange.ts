import { addDays, toPlainDateTime, toPlainDateTimeMs } from "@feldspur/core/time";
import type { AxisRange } from "../../../../model/index.ts";

/**
 * Where a time of day (typed at the playhead, without a date) is on the axis: on the day of the playhead, or,
 * where the axis does not reach the time on that day, the first time it does. So an axis over several days stays on
 * the day one looks at, and one that runs past midnight finds “01:00” from the evening before.
 *
 * @param plainTimeString “hh:mm” or “hh:mm:ss”.
 * @param playheadPlainDateTimeMs Where the playhead is; `null` for nowhere.
 * @returns The moment as `plainDateTimeMs`; `null` when the text is no time or the axis never reaches it.
 */
export function findPlainTimeInAxisRange(
  axisRange: AxisRange,
  plainTimeString: string,
  playheadPlainDateTimeMs: number | null,
): number | null {
  let plainTime: Temporal.PlainTime;
  try {
    plainTime = Temporal.PlainTime.from(plainTimeString);
  } catch {
    return null; // “soon”, “25:00”
  }
  const getPlainDateTimeMsOnDateOf = (plainDateTimeMs: number) =>
    toPlainDateTimeMs(toPlainDateTime(plainDateTimeMs).toPlainDate().toPlainDateTime(plainTime));
  const isOnAxis = (plainDateTimeMs: number) =>
    plainDateTimeMs >= axisRange.startPlainDateTimeMs && plainDateTimeMs <= axisRange.endPlainDateTimeMs;
  const onFirstDatePlainDateTimeMs = getPlainDateTimeMsOnDateOf(axisRange.startPlainDateTimeMs);
  const candidates = [
    ...(playheadPlainDateTimeMs === null ? [] : [getPlainDateTimeMsOnDateOf(playheadPlainDateTimeMs)]),
    onFirstDatePlainDateTimeMs,
    // The first day may begin after this time; every time of day comes round within the next one.
    addDays(onFirstDatePlainDateTimeMs, 1),
  ];
  return candidates.find(isOnAxis) ?? null;
}
