import { Trans, useLingui } from "@lingui/react/macro";
import { toPlainTimeString } from "@feldspur/core/time";
import { getPlainDateTimeMsAtMediaMs } from "../../../../../session/index.ts";
import type { AnchorPoint } from "../../../anchorPoints.ts";
import { formatMediaPlace } from "./mediaPlaceText.ts";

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
  const { i18n } = useLingui();
  const placePlainDateTimeMs = getPlainDateTimeMsAtMediaMs(referencePoint.source, referencePoint.atMediaMs);
  if (placePlainDateTimeMs === null) return formatMediaPlace(referencePoint, i18n);
  const plainTimeString = toPlainTimeString(placePlainDateTimeMs);
  const plainTime = <time dateTime={plainTimeString}>{plainTimeString}</time>;
  if (!isInSentence) return plainTime;
  return (
    <Trans comment="A time of day inside a sentence of fine alignment, like “10:12:21 Uhr”; the placeholder is the time, hh:mm:ss">
      {plainTime} Uhr
    </Trans>
  );
}
