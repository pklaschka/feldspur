/** When a moment of the montage is, in the words that stand in the picture: in the preview and in the montage video. */
import { convertPlainDateTimeMsToEpochMs, toPlainTimeString } from "@feldspur/core/time";
import type { OverlayFrame } from "@feldspur/media";

/**
 * Gives the function that writes when a moment is: “14.09.2026, 10:41:07 MESZ”. The day and the time zone always stand
 * beside the time of day, so every picture of the montage says by itself when it was, also after midnight; the zone in
 * the short form German has for it at that moment (“MEZ”, “MESZ”), otherwise as the distance to world time (“GMT-5”).
 * The card of a skipped gap stands for the whole gap, so it only says about when that begins: “14.09.2026, ≈ 10:58
 * MESZ”.
 *
 * @param timeZone Time zone of the session (IANA name).
 * @param options.clockWord What stands behind the time of day, with its space: “ Uhr” in the preview. The montage video
 *   has nothing there: its pictures stay as they are in videos already cited.
 * @param options.isDateUnknown Nobody knows the date of the session yet (`SessionTranscriptHeader.isDateUnknown`).
 *   Then only the time of day stands there: the day would be invented, and the zone's short form depends on it.
 */
export function createMomentFormatter(
  timeZone: string,
  { clockWord = "", isDateUnknown = false }: { clockWord?: string; isDateUnknown?: boolean } = {},
): (overlayFrame: Pick<OverlayFrame, "kind" | "plainDateTimeMs">) => string {
  const dateTimeFormat = new Intl.DateTimeFormat("de", {
    timeZone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZoneName: "short",
  });
  return ({ kind: montageShotKind, plainDateTimeMs }) => {
    const dateTimeParts = dateTimeFormat.formatToParts(convertPlainDateTimeMsToEpochMs(plainDateTimeMs, timeZone));
    const getPart = (type: Intl.DateTimeFormatPartTypes) =>
      dateTimeParts.find((dateTimePart) => dateTimePart.type === type)?.value ?? "";
    const plainTimeText =
      montageShotKind === "card"
        ? `≈ ${toPlainTimeString(plainDateTimeMs, { smallestUnit: "minute" })}`
        : toPlainTimeString(plainDateTimeMs);
    if (isDateUnknown) return `${plainTimeText}${clockWord}`;
    return `${getPart("day")}.${getPart("month")}.${getPart("year")}, ${plainTimeText}${clockWord} ${getPart("timeZoneName")}`;
  };
}
