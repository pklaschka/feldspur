import { formatFileCount } from "../../../../../i18n/index.ts";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import type { DecisionPointBodyProps } from "./ConflictInspector.tsx";
import styles from "./ConflictHeading.module.css";

/** The sentence on what is the matter, and for a group how many files more it holds for. */
export function ConflictHeading({
  decisionPoint,
  choiceCount,
}: {
  decisionPoint: DecisionPointBodyProps<"conflict">["decisionPoint"];
  choiceCount: number;
}) {
  const { i18n } = useLingui();
  const otherSources = decisionPoint.sources.filter((groupSource) => groupSource.id !== decisionPoint.source.id);
  const otherCountText = otherSources.length > 0 ? formatFileCount(otherSources, i18n) : "";
  const deviceLabel = decisionPoint.group?.deviceLabel ?? "";
  return (
    <hgroup className={styles.conflictHeading}>
      <h2 className={styles.heading}>
        <Plural
          comment="Heading in the sidebar of a contradiction; the count is that of the pieces of time evidence that disagree"
          value={choiceCount}
          _2="Zwei Zeitbelege nennen verschiedene Uhrzeiten."
          other="Zeitbelege nennen verschiedene Uhrzeiten."
        />
      </h2>
      {otherSources.length > 0 && (
        <p className={styles.summary}>
          <Trans comment="Sidebar of a group of similar contradictions, below the heading; {otherCountText}: a count like “39 Videos”; {deviceLabel}: name of the device">
            Dasselbe bei {otherCountText} mehr von {deviceLabel}.
          </Trans>
        </p>
      )}
    </hgroup>
  );
}
