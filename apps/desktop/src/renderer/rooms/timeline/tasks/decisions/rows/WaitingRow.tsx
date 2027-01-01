import { formatFileCount } from "../../../../../i18n/index.ts";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { Badge } from "../../../../../ui/index.ts";
import type { RowProps } from "./DecisionPointRow.tsx";
import { RowActionButton, RowActionLink, RowActions } from "./RowActions.tsx";
import { RowSentence } from "./RowSentence.tsx";

/**
 * Files whose place is uncertain until their device's clock is synced; they cannot be opened, the task “Uhren” settles
 * them.
 */
export function WaitingRow({ decisionPoint, onClockIsRight, onShowClocks }: RowProps<"waitsForClock">) {
  const { i18n } = useLingui();
  const fileCount = decisionPoint.sources.length;
  const fileCountText = formatFileCount(decisionPoint.sources, i18n);
  const deviceLabel = decisionPoint.device.label;
  return (
    <>
      <Badge>
        <Trans comment="Mark of a row in the list of decision points: these files wait for their device's clock to be synced">
          wartet auf die Uhr
        </Trans>
      </Badge>
      <RowSentence>
        <Plural
          comment="Row in the list of decision points; {fileCountText}: a count of files like “9 Fotos”; {deviceLabel}: name of the device"
          value={fileCount}
          one={`${fileCountText} liegt unsicher, bis die Uhr von ${deviceLabel} abgeglichen ist.`}
          other={`${fileCountText} liegen unsicher, bis die Uhr von ${deviceLabel} abgeglichen ist.`}
        />
      </RowSentence>
      <RowActions>
        <RowActionButton
          tooltip={
            <Plural
              comment="Tooltip of “Uhr von … stimmt” in the list of decision points: what follows; {fileCountText}: a count of files like “9 Fotos”"
              value={fileCount}
              one={`Die Uhr dieses Geräts ging richtig. ${fileCountText} gilt dann als sicher.`}
              other={`Die Uhr dieses Geräts ging richtig. ${fileCountText} gelten dann als sicher.`}
            />
          }
          onClick={() => onClockIsRight(decisionPoint.device.id)}
        >
          <Trans comment="Button in the list of decision points: this device's clock showed the right time; {deviceLabel}: name of the device">
            Uhr von {deviceLabel} stimmt
          </Trans>
        </RowActionButton>
        <RowActionLink onClick={onShowClocks}>
          <Trans comment="Link at the end of a row in the list of decision points: leads to the task “Uhren”">
            Zu den Uhren
          </Trans>
        </RowActionLink>
      </RowActions>
    </>
  );
}
