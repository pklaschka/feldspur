/**
 * The row of a contradiction in the list of decision points, with the sentence that says which kinds of evidence
 * disagree (`ConflictSentence`, a part of the row only).
 */
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { formatDurationWithUnit } from "../../../../i18n/index.ts";
import { Badge } from "../../../../ui/index.ts";
import { getEvidenceKindName } from "../../evidenceKindText.ts";
import { getConflictChoices } from "../conflictChoices.ts";
import { formatFileCount } from "../decisionPointText.ts";
import type { RowProps } from "./DecisionPointRow.tsx";
import { DecisionPointSubject } from "./DecisionPointSubject.tsx";
import { OpenMark, RowActionLink, RowActions } from "./RowActions.tsx";

/** A contradiction of one file, or of several files of one device alike. */
export function ConflictRow({ decisionPoint, isOpen, onOpen }: RowProps<"conflict">) {
  const { i18n } = useLingui();
  const distanceText = formatDurationWithUnit(decisionPoint.distanceMs, i18n);
  const fileCount = decisionPoint.sources.length;
  return (
    <>
      <Badge tone="bad">
        <span aria-hidden="true">≠</span>
        <span data-visually-hidden>
          <Trans comment="Read out before the distance on the mark of a contradiction in the list of decision points">
            Widerspruch, Abstand
          </Trans>
        </span>{" "}
        {distanceText}
      </Badge>
      <DecisionPointSubject
        source={decisionPoint.source}
        label={decisionPoint.group ? formatFileCount(decisionPoint.sources, i18n) : undefined}
        isOpen={isOpen}
        onOpen={() => onOpen(decisionPoint)}
      >
        <ConflictSentence decisionPoint={decisionPoint} />
      </DecisionPointSubject>
      <RowActions>
        {isOpen ? (
          <OpenMark />
        ) : (
          <RowActionLink onClick={() => onOpen(decisionPoint)}>
            {decisionPoint.group ? (
              <Plural
                comment="Link at the end of the row of a group of similar contradictions: opens the sidebar that decides all of them alike"
                value={fileCount}
                one="Für eine entscheiden"
                other="Für alle # entscheiden"
              />
            ) : (
              <Trans comment="Link at the end of the row of a contradiction: opens the sidebar that decides it">
                Entscheiden
              </Trans>
            )}
          </RowActionLink>
        )}
      </RowActions>
    </>
  );
}

/** What a contradiction's row says: which kinds of evidence disagree, or that a decision needs a second look. */
function ConflictSentence({ decisionPoint }: { decisionPoint: RowProps<"conflict">["decisionPoint"] }) {
  const { i18n } = useLingui();
  const choices = getConflictChoices(decisionPoint.source);
  const [usedChoice, otherChoice] = choices;
  const usedEvidenceKindName = usedChoice ? getEvidenceKindName(usedChoice.evidenceKind, i18n) : "";
  const otherEvidenceKindName = otherChoice ? getEvidenceKindName(otherChoice.evidenceKind, i18n) : "";
  const deviceLabel = decisionPoint.group?.deviceLabel ?? "";
  if (decisionPoint.group)
    return (
      <Trans comment="Row of a group of similar contradictions in the list of decision points, after the count of files; {usedEvidenceKindName}, {otherEvidenceKindName}: kinds of time evidence like “Metadaten”">
        von {deviceLabel}: {otherEvidenceKindName} und {usedEvidenceKindName} nennen verschiedene Uhrzeiten
      </Trans>
    );
  if (decisionPoint.source.conflict.state === "stale")
    return (
      <Trans comment="Row in the list of decision points, after the file's short label: a decision needs a second look">
        Seit deiner Entscheidung hat sich ein Zeitbeleg geändert
      </Trans>
    );
  return choices.length === 2 ? (
    <Trans comment="Row of a contradiction in the list of decision points, after the file's short label; {usedEvidenceKindName}, {otherEvidenceKindName}: kinds of time evidence like “Metadaten”">
      {otherEvidenceKindName} und {usedEvidenceKindName} nennen verschiedene Uhrzeiten
    </Trans>
  ) : (
    <Trans comment="Row of a contradiction in the list of decision points, after the file's short label">
      Zeitbelege nennen verschiedene Uhrzeiten
    </Trans>
  );
}
