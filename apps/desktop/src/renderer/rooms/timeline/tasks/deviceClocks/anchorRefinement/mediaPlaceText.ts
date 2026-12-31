import type { I18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { formatDurationDigits } from "../../../../../i18n/index.ts";
import type { AnchorPoint } from "../../../anchorPoints.ts";

/**
 * How far into its recording a place lies: “6:10 in A-01”. It names the place an anchor ties where the recording that
 * stands still has no time of day, and stands beside the time of day for screen readers.
 *
 * @param fractionDigits With how many decimals the seconds are written.
 */
export function formatMediaPlace(referencePoint: AnchorPoint, i18n: I18n, fractionDigits = 0): string {
  const mediaPlaceDigits = formatDurationDigits(referencePoint.atMediaMs, { fractionDigits, locale: i18n.locale });
  const referenceLabel = referencePoint.source.label;
  return i18n._(
    msg({
      comment:
        "The place an anchor ties, for a recording whose time of day is not known; {mediaPlaceDigits}: how far into the recording, like 6:10; {referenceLabel}: short label of the recording",
      message: `${mediaPlaceDigits} in ${referenceLabel}`,
    }),
  );
}
