import { Trans, useLingui } from "@lingui/react/macro";
import { Badge } from "../../../../ui/index.ts";
import { getEvidenceKindName } from "../../evidenceKindText.ts";
import type { RowProps } from "./DecisionPointRow.tsx";
import { DecisionPointSubject } from "./DecisionPointSubject.tsx";
import { DecisionReason } from "./DecisionReason.tsx";
import { RowActionLink, RowActions } from "./RowActions.tsx";

/** A decision or confirmation the researcher made: what applies, the reason, and the way back. */
export function DecidedRow({ point, isOpen, onOpen, onTakeBack }: RowProps<"decided">) {
  const { i18n } = useLingui();
  const decision = point.source.decision;
  const basisKindName = decision?.basisId != null ? getEvidenceKindName(decision.basisKind, i18n) : null;
  const reason = decision?.reason.trim() ?? "";
  return (
    <>
      <Badge tone="good" icon="check">
        <Trans comment="Mark of a row in the list of points to decide: the researcher has decided this one">
          entschieden
        </Trans>
      </Badge>
      <DecisionPointSubject source={point.source} isOpen={isOpen} onOpen={() => onOpen(point)}>
        {basisKindName === null ? (
          <Trans comment="Row of a decided point, after the file's short label: the researcher confirmed the file's place">
            Lage von dir bestätigt
          </Trans>
        ) : (
          <Trans comment="Row of a decided point, after the file's short label; {basisKindName}: kind of time evidence like “Dateiname”">
            {basisKindName} gilt
          </Trans>
        )}
        {reason !== "" && <DecisionReason reason={reason} />}
      </DecisionPointSubject>
      <RowActions>
        <RowActionLink onClick={() => onTakeBack(point)}>
          <Trans comment="Link at the end of the row of a decided point: takes the decision back">Zurücknehmen</Trans>
        </RowActionLink>
      </RowActions>
    </>
  );
}
