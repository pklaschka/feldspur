import { Trans, useLingui } from "@lingui/react/macro";
import { Badge } from "../../../../../ui/index.ts";
import { getEvidenceKindName } from "../../../../../files/index.ts";
import type { RowProps } from "./DecisionPointRow.tsx";
import { DecisionPointSubject } from "./DecisionPointSubject.tsx";
import { DecisionReason } from "./DecisionReason.tsx";
import { RowActionLink, RowActions } from "./RowActions.tsx";

/** A decision or confirmation the researcher made: what applies, the reason, and the way back. */
export function DecidedRow({ decisionPoint, isOpen, onOpen, onTakeBack }: RowProps<"decided">) {
  const { i18n } = useLingui();
  const decision = decisionPoint.source.decision;
  const placementBasisKindName =
    decision?.placementBasisId != null ? getEvidenceKindName(decision.placementBasisKind, i18n) : null;
  const reason = decision?.reason.trim() ?? "";
  return (
    <>
      <Badge tone="good" icon="check">
        <Trans comment="Mark of a row in the list of decision points: the researcher has decided this one">
          entschieden
        </Trans>
      </Badge>
      <DecisionPointSubject source={decisionPoint.source} isOpen={isOpen} onOpen={() => onOpen(decisionPoint)}>
        {placementBasisKindName === null ? (
          <Trans comment="Row of a decided decision point, after the file's short label: the researcher confirmed the file's place">
            Lage von dir bestätigt
          </Trans>
        ) : (
          <Trans comment="Row of a decided decision point, after the file's short label; {placementBasisKindName}: kind of time evidence like “Dateiname”">
            {placementBasisKindName} gilt
          </Trans>
        )}
        {reason !== "" && <DecisionReason reason={reason} />}
      </DecisionPointSubject>
      <RowActions>
        <RowActionLink onClick={() => onTakeBack(decisionPoint)}>
          <Trans comment="Link at the end of the row of a decided decision point: takes the decision back">
            Zurücknehmen
          </Trans>
        </RowActionLink>
      </RowActions>
    </>
  );
}
