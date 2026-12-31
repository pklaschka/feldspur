/**
 * “Lupe” in the bar above a scan page (`ScanPageToolbar`).
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { CommandButton } from "../../../../../ui/index.ts";
import { TIMELINE_COMMANDS } from "../../../commands.ts";

/**
 * The button “Lupe” of the command `toggleScanPageMagnifier` with its key L on it and a tooltip on what the
 * magnifier does; shown as pressed while the magnifier is on.
 */
export function ScanPageMagnifierButton({ isMagnifierOn }: { isMagnifierOn: boolean }) {
  const { t } = useLingui();
  return (
    <CommandButton
      command={TIMELINE_COMMANDS.toggleScanPageMagnifier}
      size="sm"
      icon="zoom"
      pressed={isMagnifierOn}
      showsKeys
      detail={t({
        comment: "Tooltip of the button “Lupe” above a diary scan",
        message: "Zeigt die Stelle unter dem Zeiger doppelt so groß",
      })}
    >
      <Trans comment="Button above a diary scan: switches a magnifier on that shows the spot under the pointer twice as large">
        Lupe
      </Trans>
    </CommandButton>
  );
}
