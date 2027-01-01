/**
 * The label of a choice in the sidebar of a contradiction (`ConflictChoiceRadioGroup`).
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { getEvidenceKindName } from "../../../../../../files/index.ts";
import type { ConflictChoice } from "../../../../model/index.ts";
import { toPlainTimeStringWithSeconds } from "../../decisionPointText.ts";

/**
 * The label of a choice under “Welche Uhrzeit gilt?”, in bold: “Dateiname: Beginn 10:24:12”, the kind of a piece of
 * evidence and where the file would begin if it applied.
 */
export function ConflictChoiceLabel({ choice }: { choice: ConflictChoice }) {
  const { i18n } = useLingui();
  const evidenceKindName = getEvidenceKindName(choice.evidenceKind, i18n);
  const timeText = toPlainTimeStringWithSeconds(choice.startPlainDateTimeMs);
  return (
    <strong>
      <Trans comment="A choice in the sidebar of a contradiction; {evidenceKindName}: kind of time evidence like “Dateiname”; {timeText}: a time like 10:24:12">
        {evidenceKindName}: Beginn <time dateTime={timeText}>{timeText}</time>
      </Trans>
    </strong>
  );
}
