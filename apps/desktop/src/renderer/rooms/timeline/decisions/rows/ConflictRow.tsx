/**
 * The row of a contradiction in the list of points to decide, with the sentence that says which kinds of evidence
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
export function ConflictRow({ point, isOpen, onOpen }: RowProps<"conflict">) {
  const { i18n } = useLingui();
  const distanceText = formatDurationWithUnit(point.distanceMs, i18n);
  const fileCount = point.sources.length;
  return (
    <>
      <Badge tone="bad">
        <span aria-hidden="true">≠</span>
        <span data-visually-hidden>
          <Trans comment="Read out before the distance on the mark of a contradiction in the list of points to decide">
            Widerspruch, Abstand
          </Trans>
        </span>{" "}
        {distanceText}
      </Badge>
      <DecisionPointSubject
        source={point.source}
        label={point.group ? formatFileCount(point.sources, i18n) : undefined}
        isOpen={isOpen}
        onOpen={() => onOpen(point)}
      >
        <ConflictSentence point={point} />
      </DecisionPointSubject>
      <RowActions>
        {isOpen ? (
          <OpenMark />
        ) : (
          <RowActionLink onClick={() => onOpen(point)}>
            {point.group ? (
              <Plural
                comment="Link at the end of the row of a group of similar contradictions: opens the sidebar that decides all of them alike"
                value={fileCount}
                one="Für # entscheiden"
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
function ConflictSentence({ point }: { point: RowProps<"conflict">["point"] }) {
  const { i18n } = useLingui();
  const choices = getConflictChoices(point.source);
  const [usedChoice, otherChoice] = choices;
  const usedKindName = usedChoice ? getEvidenceKindName(usedChoice.kind, i18n) : "";
  const otherKindName = otherChoice ? getEvidenceKindName(otherChoice.kind, i18n) : "";
  const deviceLabel = point.group?.deviceLabel ?? "";
  if (point.group)
    return (
      <Trans comment="Row of a group of similar contradictions in the list of points to decide, after the count of files; {usedKindName}, {otherKindName}: kinds of time evidence like “Metadaten”">
        von {deviceLabel}: {otherKindName} und {usedKindName} nennen verschiedene Uhrzeiten
      </Trans>
    );
  if (point.source.conflict.state === "stale")
    return (
      <Trans comment="Row in the list of points to decide, after the file's short label: a decision needs a second look">
        Seit deiner Entscheidung hat sich ein Zeitbeleg geändert
      </Trans>
    );
  return choices.length === 2 ? (
    <Trans comment="Row of a contradiction in the list of points to decide, after the file's short label; {usedKindName}, {otherKindName}: kinds of time evidence like “Metadaten”">
      {otherKindName} und {usedKindName} nennen verschiedene Uhrzeiten
    </Trans>
  ) : (
    <Trans comment="Row of a contradiction in the list of points to decide, after the file's short label">
      Zeitbelege nennen verschiedene Uhrzeiten
    </Trans>
  );
}
