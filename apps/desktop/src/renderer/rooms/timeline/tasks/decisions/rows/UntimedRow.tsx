import { Trans } from "@lingui/react/macro";
import { getContextChoice } from "../../../../../files/index.ts";
import { Badge } from "../../../../../ui/index.ts";
import type { RowProps } from "./DecisionPointRow.tsx";
import { DecisionPointSubject } from "./DecisionPointSubject.tsx";
import { EnterTimeLink, RowActionLink, RowActions } from "./RowActions.tsx";

/** A file without a time of day. */
export function UntimedRow({
  decisionPoint,
  isOpen,
  sessionView,
  onOpen,
  onEnterTime,
  onKeepAsContext,
}: RowProps<"untimed">) {
  const { fileName } = decisionPoint.source;
  return (
    <>
      <Badge>
        <Trans comment="Mark of a row in the list of decision points: the file has no time of day">ohne Uhrzeit</Trans>
      </Badge>
      <DecisionPointSubject source={decisionPoint.source} isOpen={isOpen} onOpen={() => onOpen(decisionPoint)}>
        <Trans comment="Row in the list of decision points, after the file's short label; {fileName}: the file's name">
          {fileName} hat keine lesbare Uhrzeit
        </Trans>
      </DecisionPointSubject>
      <RowActions>
        <EnterTimeLink onClick={() => onEnterTime(decisionPoint.source)} />
        {getContextChoice(decisionPoint.source, sessionView) === "offer" && (
          <RowActionLink onClick={() => onKeepAsContext(decisionPoint)}>
            <Trans comment="Link at the end of the row of a file without a time: keeps it as context, out of the chronology">
              Als Kontext führen
            </Trans>
          </RowActionLink>
        )}
      </RowActions>
    </>
  );
}
