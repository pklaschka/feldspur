/**
 * What follows from a choice in the sidebar of a contradiction (`ConflictChoiceRadioGroup`).
 */
import { toMilliseconds } from "@feldspur/core/time";
import { Trans, useLingui } from "@lingui/react/macro";
import { formatDurationWithUnit, formatUncertainty } from "../../../../../../i18n/index.ts";
import type { ConflictChoice } from "../../../../model/index.ts";

/** Properties of `ConflictChoiceConsequence`. */
export interface ConflictChoiceConsequenceProps {
  choice: ConflictChoice;
  /** The file's short label, such as V-03. */
  fileLabel: string;
}

/** From this uncertainty on a choice says how precise the place would be; below it the place counts as certain. */
const NOTABLE_UNCERTAINTY_MS = toMilliseconds({ seconds: 2 });

/**
 * The line below a choice under “Welche Uhrzeit gilt?”: what follows from it, “dann bleibt V-03, wo es jetzt liegt” or
 * “dann rückt V-03 um 7:28 Min. nach hinten”, and from a notable uncertainty on how precise the place would be.
 */
export function ConflictChoiceConsequence({ choice, fileLabel }: ConflictChoiceConsequenceProps) {
  const { i18n } = useLingui();
  const distanceText = formatDurationWithUnit(Math.abs(choice.moveMs), i18n);
  const precision =
    choice.uncertaintyMs > NOTABLE_UNCERTAINTY_MS ? formatUncertainty(choice.uncertaintyMs, i18n) : null;
  return (
    <>
      {choice.isCurrent ? (
        <Trans comment="Below a choice in the sidebar of a contradiction: what follows; {fileLabel}: short label of the file like V-03">
          dann bleibt {fileLabel}, wo es jetzt liegt
        </Trans>
      ) : choice.moveMs > 0 ? (
        <Trans comment="Below a choice in the sidebar of a contradiction: what follows; {fileLabel}: short label of the file like V-03; {distanceText}: like 7:28 Min.">
          dann rückt {fileLabel} um {distanceText} nach hinten
        </Trans>
      ) : (
        <Trans comment="Below a choice in the sidebar of a contradiction: what follows; {fileLabel}: short label of the file like V-03; {distanceText}: like 7:28 Min.">
          dann rückt {fileLabel} um {distanceText} nach vorn
        </Trans>
      )}
      {precision !== null && (
        <>
          {" "}
          <Trans comment="After what follows from a choice in the sidebar of a contradiction: how precise the place would be; {precision}: like ±5 Min.">
            und liegt auf {precision} genau
          </Trans>
        </>
      )}
    </>
  );
}
