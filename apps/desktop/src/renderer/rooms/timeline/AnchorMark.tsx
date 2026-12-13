import { useLingui } from "@lingui/react/macro";
import { toPlainTimeString } from "@feldspur/core/time";
import { memo } from "react";
import { Icon, toCSSVars } from "../../ui/index.ts";
import { AnchorLink } from "./AnchorLink.tsx";
import { formatPercent } from "./axis.ts";
import type { TrackAnchorEnd } from "./tracks.ts";
import styles from "./AnchorMark.module.css";

/** Properties of `AnchorMark`. */
export interface AnchorMarkProps {
  anchorEnd: TrackAnchorEnd;
  /** The card of this end's anchor is open. */
  isOpen: boolean;
  /** Id of the card (`AnchorCard`), which the mark opens as its button. */
  anchorCardId: string;
  /** Says which anchor the card is to show; keep it stable, or every mark is drawn anew. */
  onOpen: (anchorId: string) => void;
}

/**
 * One end of a set anchor on a track of the time axis: a round mark with the anchor sign at the moment the anchor
 * ties. The lower of the two ends brings the dashed line up to the other (`AnchorLink`). A button: it opens the
 * card that says what the anchor ties and lets one delete it (`AnchorCard`).
 */
export const AnchorMark = memo(function AnchorMark({ anchorEnd, isOpen, anchorCardId, onOpen }: AnchorMarkProps) {
  const { t } = useLingui();
  const { anchor, axisFraction, trackCountUpToOtherEnd } = anchorEnd;
  // Written here, not the view's `description`: that is a German sentence from the main process.
  const [firstLabel, secondLabel] = anchorEnd.fileLabels;
  const plainTimeString = toPlainTimeString(anchorEnd.momentPlainDateTimeMs);
  return (
    <>
      {trackCountUpToOtherEnd > 0 && <AnchorLink axisFraction={axisFraction} trackCount={trackCountUpToOtherEnd} />}
      <button
        type="button"
        className={styles.anchorMark}
        style={toCSSVars({ at: formatPercent(axisFraction) })}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-label={t({
          comment:
            "Read out for an anchor's mark on the time axis; {firstLabel}, {secondLabel}: short labels of the two files it ties, like A-01 and V-02; {plainTimeString}: time of day of the moment, hh:mm:ss",
          message: `Anker: ${firstLabel} = ${secondLabel} bei ${plainTimeString}`,
        })}
        // As the card's button, the browser does not take a click on the mark for a click elsewhere that closes the card.
        {...{ commandfor: anchorCardId, command: "show-popover" }}
        onClick={() => onOpen(anchor.id)}
      >
        <Icon name="anchor" />
      </button>
    </>
  );
});
