import { Trans, useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { IconButton, toCSSVars } from "../../../../../../ui/index.ts";
import {
  findAnchorPlaceLimits,
  getAnchorPlaceFrame,
  getAnchorPlaceStripRange,
  type AnchorPlaceEnvelopes,
} from "../anchorPlace.ts";
import { AnchorPlaceSlider } from "./AnchorPlaceSlider.tsx";
import { type DevicePixelSize, observeDevicePixelSize } from "../waveforms/index.ts";
import type { LoudSpot } from "../loudSpot.ts";
import type { AnchorRefinement } from "../../../../model/index.ts";
import styles from "./AnchorPlaceStrip.module.css";

/** Properties of `AnchorPlaceStrip`. */
export interface AnchorPlaceStripProps {
  /** Id for the strip itself, the slider, so the focus can be brought to it. */
  sliderId: string;
  /** The anchor as it stands; the chosen place is counted from its own. */
  anchorRefinement: AnchorRefinement;
  anchorPlaceOffsetMs: number;
  refinementOffsetMs: number;
  visibleDurationMs: number;
  envelopes: AnchorPlaceEnvelopes;
  /** Takes the wanted place; whoever takes it keeps it where both recordings run. */
  onChoosePlace: (anchorPlaceOffsetMs: number) => void;
  /** Takes the loud spot a click landed at; its exact peak is still to be read from the file. */
  onChooseLoudSpot: (loudSpot: LoudSpot) => void;
}

/** How large the strip is and where it stands in its row; the pixels are CSS pixels, the size is in device pixels. */
interface StripLayout {
  stripSize: DevicePixelSize;
  stripLeftPx: number;
}

/** The layout while nothing is laid out (in tests without layout). */
const UNMEASURED_STRIP_LAYOUT: StripLayout = {
  stripSize: { widthPx: 600, heightPx: 42, pixelRatio: 1 },
  stripLeftPx: 0,
};

/**
 * The row above the waveforms of fine alignment in which one chooses the place the anchor ties (“Stelle”): a strip with
 * the whole stretch both recordings share, and ‹ › to go a view earlier or later. The recordings keep how they lie to
 * each other; only the place at which one looks, listens and aligns moves. A wedge leads from the
 * frame on the strip (`AnchorPlaceSlider`) down to the edges of the waveforms. Shows nothing for recordings that share
 * no stretch or whose lengths are not known.
 */
export function AnchorPlaceStrip(props: AnchorPlaceStripProps) {
  const { anchorRefinement, anchorPlaceOffsetMs, refinementOffsetMs, visibleDurationMs, onChoosePlace } = props;
  const { t } = useLingui();
  const [{ stripSize, stripLeftPx }, observeStripLayout] = useStripLayout();
  const anchorPlaceLimits = findAnchorPlaceLimits(anchorRefinement, refinementOffsetMs);
  if (!anchorPlaceLimits) return null;
  const stripRange = getAnchorPlaceStripRange(findAnchorPlaceLimits(anchorRefinement, 0), anchorPlaceLimits);
  const stripWidthPx = stripSize.widthPx / stripSize.pixelRatio;
  const placeFrame = getAnchorPlaceFrame(stripRange, anchorPlaceOffsetMs, visibleDurationMs, stripWidthPx);
  return (
    <div className={styles.anchorPlaceStrip}>
      <p className={styles.label}>
        <Trans comment="Label of the strip above the waveforms of fine alignment on which one chooses the place at which the anchor ties both recordings">
          Stelle
        </Trans>
      </p>
      <PlaceStepButton
        className={styles.earlier}
        label={t({
          comment: "Name of the button ‹ beside the strip in fine alignment: goes one visible stretch earlier",
          message: "Einen Ausschnitt früher",
        })}
        isAtLimit={anchorPlaceOffsetMs <= anchorPlaceLimits.startPlaceOffsetMs}
        onStep={() => onChoosePlace(anchorPlaceOffsetMs - visibleDurationMs)}
      />
      <AnchorPlaceSlider
        {...props}
        observeStrip={observeStripLayout}
        anchorPlaceLimits={anchorPlaceLimits}
        stripView={{ stripRange, anchorPlaceOffsetMs, placeFrame, stripWidthPx }}
        stripSize={stripSize}
      />
      <PlaceStepButton
        className={styles.later}
        label={t({
          comment: "Name of the button › beside the strip in fine alignment: goes one visible stretch later",
          message: "Einen Ausschnitt später",
        })}
        isAtLimit={anchorPlaceOffsetMs >= anchorPlaceLimits.endPlaceOffsetMs}
        onStep={() => onChoosePlace(anchorPlaceOffsetMs + visibleDurationMs)}
      />
      <span
        className={styles.wedge}
        style={toCSSVars({
          "wedge-start": `${stripLeftPx + placeFrame.leftPx}px`,
          "wedge-end": `${stripLeftPx + placeFrame.leftPx + placeFrame.widthPx}px`,
        })}
      />
    </div>
  );
}

/** ‹ or ›: a whole view earlier or later. At the end of the shared stretch it rests and keeps the focus. */
function PlaceStepButton(props: { className: string; label: string; isAtLimit: boolean; onStep: () => void }) {
  return (
    <IconButton
      icon="chevron"
      variant="default"
      size="sm"
      className={props.className}
      label={props.label}
      aria-disabled={props.isAtLimit || undefined}
      onClick={() => {
        if (!props.isAtLimit) props.onStep();
      }}
    />
  );
}

/**
 * The size of the strip and where it stands in its row, which the pictures, the frame and the wedge need in pixels.
 *
 * @returns The layout, and the ref callback for the strip's element.
 */
function useStripLayout() {
  const [stripLayout, setStripLayout] = useState(UNMEASURED_STRIP_LAYOUT);
  const observeStripLayout = (stripElement: HTMLDivElement) =>
    observeDevicePixelSize(stripElement, (stripSize) => {
      if (stripSize.widthPx === 0) return;
      const stripBox = stripElement.getBoundingClientRect();
      const rowBox = stripElement.closest(`.${styles.anchorPlaceStrip}`)?.getBoundingClientRect() ?? stripBox;
      setStripLayout({ stripSize, stripLeftPx: stripBox.left + stripElement.clientLeft - rowBox.left });
    });
  return [stripLayout, observeStripLayout] as const;
}
