/** The ways out of a failed export (`FailedCard.tsx`), each as a button. Which ones, `exportFailureDiagnosis.ts` says. */
import { Trans, useLingui } from "@lingui/react/macro";
import type { ExportSpaceNeed, ProjectExportDefaults, SessionExportRequest } from "../../../../shared/api/index.ts";
import { Button, CommandButton } from "../../../ui/index.ts";
import { formatVideoHeight } from "../../../i18n/index.ts";
import { EXPORT_COMMANDS } from "../commands.ts";
import type { ExportFailureDiagnosis, ExportFailureRemedy } from "./exportFailureDiagnosis.ts";

/** What every button of a remedy is given. */
interface RemedyButtonProps {
  /** The first remedy of the card is its main button. */
  isMain: boolean;
  isExportBlocked: boolean;
  /** The request that tries the same again. */
  repeatedRequest: SessionExportRequest;
  onStartExport: (request: SessionExportRequest) => void;
}

/** One remedy as its button. */
export function RemedyButton({
  remedy,
  exportFailureDiagnosis,
  projectExportDefaults,
  onShowPathToFix,
  ...buttonProps
}: RemedyButtonProps & {
  remedy: ExportFailureRemedy;
  exportFailureDiagnosis: ExportFailureDiagnosis;
  projectExportDefaults: ProjectExportDefaults;
  onShowPathToFix: () => void;
}) {
  const { spaceNeed, smallerVideoHeight } = exportFailureDiagnosis;
  if (remedy === "showPathToFix")
    return <ShowPathToFixButton isMain={buttonProps.isMain} onShowPathToFix={onShowPathToFix} />;
  if (remedy === "otherFolder")
    return (
      <CommandButton
        command={EXPORT_COMMANDS.chooseOneTimeExportFolder}
        variant={buttonProps.isMain ? "primary" : undefined}
      />
    );
  if (remedy === "retryAfterFreeingSpace")
    return <RetryAfterFreeingSpaceButton {...buttonProps} spaceNeed={spaceNeed} />;
  if (remedy === "smallerVideo" && smallerVideoHeight !== null)
    return (
      <SmallerVideoButton
        {...buttonProps}
        smallerVideoHeight={smallerVideoHeight}
        projectExportDefaults={projectExportDefaults}
      />
    );
  return <RetryButton {...buttonProps} />;
}

/** “Im Ordner zeigen”: shows what is in the way, marked in the file manager, for the person to clear. */
function ShowPathToFixButton({ isMain, onShowPathToFix }: { isMain: boolean; onShowPathToFix: () => void }) {
  return (
    <Button variant={isMain ? "primary" : undefined} icon="folder" onClick={onShowPathToFix}>
      <Trans comment="Room “Ausgabe”, card of a failed export: shows the file that is in the way in the system's file manager">
        Im Ordner zeigen
      </Trans>
    </Button>
  );
}

/** “Platz geschaffen, erneut versuchen”, with a tooltip on which drive the space is missing. */
function RetryAfterFreeingSpaceButton(props: RemedyButtonProps & { spaceNeed: ExportSpaceNeed | null }) {
  const { t } = useLingui();
  return (
    <Button
      variant={props.isMain ? "primary" : undefined}
      disabled={props.isExportBlocked}
      tooltip={
        props.spaceNeed === "workFolder"
          ? t`Wenn du auf dem Systemlaufwerk inzwischen Platz geschaffen hast`
          : t`Wenn du im Ausgabeordner inzwischen Platz geschaffen hast`
      }
      onClick={() => props.onStartExport(props.repeatedRequest)}
    >
      <Trans comment="Room “Ausgabe”, card of a failed export for lack of space: tries again into the same folder">
        Platz geschaffen, erneut versuchen
      </Trans>
    </Button>
  );
}

/** “Dieses Mal in 540p ausgeben”, with a tooltip that the defaults stay as they are. */
function SmallerVideoButton(
  props: RemedyButtonProps & { smallerVideoHeight: number; projectExportDefaults: ProjectExportDefaults },
) {
  const { t } = useLingui();
  const { smallerVideoHeight } = props;
  const smallerHeightName = formatVideoHeight(smallerVideoHeight);
  const defaultHeightName = formatVideoHeight(props.projectExportDefaults.videoHeight);
  return (
    <Button
      variant={props.isMain ? "primary" : undefined}
      disabled={props.isExportBlocked}
      tooltip={t({
        comment: "Room “Ausgabe”, tooltip of “Dieses Mal in 540p ausgeben”; {defaultHeightName}: like 720p",
        message: `Die Vorgabe für die anderen Einsätze bleibt bei ${defaultHeightName}.`,
      })}
      onClick={() => props.onStartExport({ ...props.repeatedRequest, overrides: { videoHeight: smallerVideoHeight } })}
    >
      <Trans comment="Room “Ausgabe”, card of a failed export for lack of space: exports once in a smaller resolution; {smallerHeightName}: like 540p">
        Dieses Mal in {smallerHeightName} ausgeben
      </Trans>
    </Button>
  );
}

/** “Erneut versuchen”. */
function RetryButton({ isMain, isExportBlocked, repeatedRequest, onStartExport }: RemedyButtonProps) {
  return (
    <Button
      variant={isMain ? "primary" : undefined}
      disabled={isExportBlocked}
      onClick={() => onStartExport(repeatedRequest)}
    >
      <Trans comment="Room “Ausgabe”, card of a failed export: tries again into the same folder">
        Erneut versuchen
      </Trans>
    </Button>
  );
}
