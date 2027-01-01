import type { SourceKind } from "@feldspur/core";
import { useLingui } from "@lingui/react/macro";
import { toCSSVars } from "../../../../../ui/index.ts";
import { getEvidenceKindName } from "../../../../../files/index.ts";
import type { ConflictChoice } from "../../../model/index.ts";
import { toPlainTimeStringWithSeconds } from "../decisionPointText.ts";
import styles from "./EvidenceBand.module.css";

/** Properties of `EvidenceBand`. */
export interface EvidenceBandProps {
  /** The pieces of evidence that name different times; at least two for the band to say anything. */
  choices: readonly ConflictChoice[];
  /** The kind of the file: the mark of the piece its place rests on bears that color. */
  sourceKind: SourceKind;
}

/** Where the first mark is on the band, as a share of its width (6 % as in the design). */
const FIRST_MARK_FRACTION = 0.06;
/**
 * The share of the band's width the steps between marks divide up, at least in two: two marks are at 6 % and 54 % as in
 * the design.
 */
const MARK_STEPS_FRACTION = 0.96;

/** Up to this many marks are placed side by side; more would overlap and are placed one below the other. */
const MAX_MARKS_IN_A_ROW = 2;

/**
 * The band in the sidebar of a contradiction: the times the pieces of evidence name, earliest first, each as a mark
 * with its kind and time (“Dateiname 10:24:12”, “Metadaten 10:31:40”). The marks are placed in the order of time at
 * even steps, not to scale: two times seconds apart would otherwise overlap. More than two are placed one below the
 * other. The mark of the piece the place rests on bears the color of the file's kind, the others the warning color; a
 * list for screen readers.
 */
export function EvidenceBand({ choices, sourceKind }: EvidenceBandProps) {
  const { i18n } = useLingui();
  const ordered = choices.toSorted((first, second) => first.startPlainDateTimeMs - second.startPlainDateTimeMs);
  const stepFraction = MARK_STEPS_FRACTION / Math.max(2, ordered.length);
  return (
    <ul className={styles.evidenceBand} data-stacked={ordered.length > MAX_MARKS_IN_A_ROW || undefined}>
      {ordered.map((choice, index) => {
        const startPlainTimeString = toPlainTimeStringWithSeconds(choice.startPlainDateTimeMs);
        return (
          <li
            key={choice.evidenceId}
            className={styles.mark}
            data-kind={choice.isCurrent ? sourceKind : undefined}
            style={toCSSVars({ "mark-position": `${(FIRST_MARK_FRACTION + index * stepFraction) * 100}%` })}
          >
            {/* plain: one element, so the mark's gap does not part the words */}
            <span>
              {getEvidenceKindName(choice.evidenceKind, i18n)}{" "}
              <time dateTime={startPlainTimeString}>{startPlainTimeString}</time>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
