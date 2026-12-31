/**
 * The switch “Beide Seiten | Links | Rechts” in the bar above a scanned double page (`ScanPageToolbar`).
 */
import { useLingui } from "@lingui/react/macro";
import { Segmented } from "../../../../../ui/index.ts";
import { SCAN_SPREAD_SIDES, type ScanSpreadSide } from "./scanSpreadSides.ts";

/** Properties of `ScanSpreadSideSwitch`. */
export interface ScanSpreadSideSwitchProps {
  shownSide: ScanSpreadSide;
  onShownSideChange: (shownSide: ScanSpreadSide) => void;
}

/**
 * Which of the two pages of a scanned double page is shown: both, or the left or right one in full width
 * (`SCAN_SPREAD_SIDES`). Show it only for a scan page that is a double page.
 */
export function ScanSpreadSideSwitch({ shownSide, onShownSideChange }: ScanSpreadSideSwitchProps) {
  const { t } = useLingui();
  return (
    <Segmented
      size="sm"
      label={t({
        comment: "Name of the switch above a scanned double page of the diary: which of its two pages is shown",
        message: "Gezeigte Seite",
      })}
      value={shownSide}
      onChange={onShownSideChange}
      choices={(Object.keys(SCAN_SPREAD_SIDES) as ScanSpreadSide[]).map((side) => ({
        value: side,
        label: t(SCAN_SPREAD_SIDES[side].label),
      }))}
    />
  );
}
