import { useLingui } from "@lingui/react/macro";
import { toPlainTimeString } from "@feldspur/core/time";
import { memo } from "react";
import { Icon, toCSSVars } from "../../../../ui/index.ts";
import { formatPercent } from "../../../../session/index.ts";
import { AnchorLink } from "./AnchorLink.tsx";
import type { AnchorPointPlacement } from "../tracks/index.ts";
import styles from "./AnchorMark.module.css";
import { getInvokerProps } from "../../../../ui/index.ts";

/** Properties of `AnchorMark`. */
export interface AnchorMarkProps {
  anchorPointPlacement: AnchorPointPlacement;
  /** The card of this point's anchor is open. */
  isOpen: boolean;
  /** Id of the card (`AnchorCard`), which the mark opens as its button. */
  anchorCardId: string;
  /** Says which anchor the card is to show; keep it stable, or every mark is drawn anew. */
  onOpen: (anchorId: string) => void;
}

/**
 * One point of a set anchor on a track of the time axis: a round mark with the anchor sign at the moment the anchor
 * ties. The lower of the two points brings the dashed line up to the other (`AnchorLink`). A button: it opens the
 * card that says what the anchor ties and lets one delete it (`AnchorCard`).
 */
export const AnchorMark = memo(function AnchorMark({
  anchorPointPlacement,
  isOpen,
  anchorCardId,
  onOpen,
}: AnchorMarkProps) {
  const { t } = useLingui();
  const { anchor, axisFraction, trackIndex, otherPointTrackIndex, otherPointAxisFraction } = anchorPointPlacement;
  // The lower point draws the line; two points on the same track have none.
  const linkTrackCount = otherPointTrackIndex === null ? 0 : Math.max(0, trackIndex - otherPointTrackIndex);
  // Written here, not the view's `description`: that is a German sentence from the main process.
  const [firstLabel, secondLabel] = anchorPointPlacement.fileLabels;
  const plainTimeString = toPlainTimeString(anchorPointPlacement.momentPlainDateTimeMs);
  return (
    <>
      {linkTrackCount > 0 && otherPointAxisFraction !== null && (
        <AnchorLink
          axisFraction={axisFraction}
          otherPointAxisFraction={otherPointAxisFraction}
          trackCount={linkTrackCount}
        />
      )}
      <button
        type="button"
        className={styles.anchorMark}
        style={toCSSVars({ "axis-fraction": formatPercent(axisFraction) })}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-label={t({
          comment:
            "Read out for an anchor's mark on the time axis; {firstLabel}, {secondLabel}: short labels of the two files it ties, like A-01 and V-02; {plainTimeString}: time of day of the moment, hh:mm:ss",
          message: `Anker: ${firstLabel} = ${secondLabel} bei ${plainTimeString}`,
        })}
        // As the card's button, the browser does not take a click on the mark for a click elsewhere that closes the card.
        {...getInvokerProps(anchorCardId, "show-popover")}
        onClick={() => onOpen(anchor.id)}
      >
        <Icon name="anchor" />
      </button>
    </>
  );
});
