import { Trans } from "@lingui/react/macro";
import { toPlainTimeString } from "@feldspur/core/time";
import { formatDurationDigits } from "../../i18n/index.ts";
import type { AnchorPoint } from "./anchorPoints.ts";

/** Properties of `AnchorPlaceText`. */
export interface AnchorPlaceTextProps {
  /** The point in the recording that stands still. */
  referencePoint: AnchorPoint;
  /** Inside a sentence the word “Uhr” follows the time of day. */
  isInSentence?: boolean;
}

/**
 * The place an anchor ties, in words: the time of day (“10:12:21”), or how far into the recording it lies (“6:10 in
 * A-01”) while the recording has no place on the time axis.
 */
export function AnchorPlaceText({ referencePoint, isInSentence }: AnchorPlaceTextProps) {
  const { source, atMediaMs } = referencePoint;
  if (source.startPlainDateTimeMs === null) {
    const mediaPlaceDigits = formatDurationDigits(atMediaMs);
    const referenceLabel = source.label;
    return (
      <Trans comment="The place an anchor ties, for a recording whose time of day is not known; {mediaPlaceDigits}: how far into the recording, like 6:10; {referenceLabel}: short label of the recording">
        {mediaPlaceDigits} in {referenceLabel}
      </Trans>
    );
  }
  const plainTimeString = toPlainTimeString(source.startPlainDateTimeMs + atMediaMs);
  const plainTime = <time dateTime={plainTimeString}>{plainTimeString}</time>;
  if (!isInSentence) return plainTime;
  return (
    <Trans comment="A time of day inside a sentence of fine alignment, like “10:12:21 Uhr”; the placeholder is the time, hh:mm:ss">
      {plainTime} Uhr
    </Trans>
  );
}
