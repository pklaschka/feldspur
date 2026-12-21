import { Trans, useLingui } from "@lingui/react/macro";
import { formatUncertainty } from "../../../../i18n/index.ts";
import { Badge } from "../../../../ui/index.ts";
import type { RowProps } from "./DecisionPointRow.tsx";
import { DecisionPointSubject } from "./DecisionPointSubject.tsx";
import { EnterTimeLink, RowActionLink, RowActions } from "./RowActions.tsx";

/** A file whose place is uncertain: the researcher looks and confirms it, or enters a better time. */
export function UncertainRow({ point, isOpen, onOpen, onEnterTime, onConfirmPlace }: RowProps<"uncertain">) {
  const { i18n } = useLingui();
  const { fileName, uncertaintyMs } = point.source;
  const uncertainty = uncertaintyMs === null ? null : formatUncertainty(uncertaintyMs, i18n);
  return (
    <>
      <Badge tone="warn">
        <Trans comment="Mark of a row in the list of points to decide: the file's place on the time axis is uncertain">
          unsichere Lage
        </Trans>
      </Badge>
      <DecisionPointSubject source={point.source} isOpen={isOpen} onOpen={() => onOpen(point)}>
        {uncertainty === null ? (
          <Trans comment="Row in the list of points to decide, after the file's short label; {fileName}: the file's name">
            {fileName} liegt unsicher
          </Trans>
        ) : (
          <Trans comment="Row in the list of points to decide, after the file's short label; {fileName}: the file's name; {uncertainty}: like ±5 Min.">
            {fileName} liegt unsicher ({uncertainty})
          </Trans>
        )}
      </DecisionPointSubject>
      <RowActions>
        <RowActionLink onClick={(event) => onConfirmPlace(point, event.detail > 0)}>
          <Trans comment="Link at the end of the row of a file with an uncertain place: the researcher has looked, the place is right">
            Lage passt
          </Trans>
        </RowActionLink>
        <EnterTimeLink onClick={() => onEnterTime(point.source)} />
      </RowActions>
    </>
  );
}
