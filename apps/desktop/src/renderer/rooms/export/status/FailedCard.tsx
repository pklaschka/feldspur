import { restoreFromWire } from "@feldspur/core/errors";
import { isExportFileInFolder } from "@feldspur/media/export-files";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import type { ReactNode, Ref } from "react";
import type { ProjectExportDefaults, SessionExportOutcome } from "../../../../shared/api/index.ts";
import { ErrorNote, getShownError } from "../../../errors/index.ts";
import { formatBytes } from "../../../i18n/index.ts";
import { getRepeatedRequest, type ExportRoomActions } from "../exportRoomActions.ts";
import { RemedyButton } from "./RemedyButton.tsx";
import { diagnoseExportFailure, DISK_FULL_CODE, NOT_ENOUGH_SPACE_CODE } from "./exportFailureDiagnosis.ts";
import {
  DismissOutcomeButton,
  ExportBlockedNote,
  StatusCard,
  StatusCardActions,
  StatusCardNote,
} from "./StatusCard.tsx";

/** The export that failed, as the main process answered it. */
type FailedOutcome = Extract<SessionExportOutcome, { outcomeKind: "failed" }>;

/**
 * The card of a failed export (design `ordner-fehler`), with a border in the bad color and read out when it appears:
 * “Die Ausgabe ist nicht fertig geworden.”, the reason in the words of the error (for lack of space only the sentence,
 * otherwise also its details), how many files already lie in the folder, and the ways out one below the other, which
 * depend on the reason. Last of them is “Abbrechen”, which closes the card.
 */
export function FailedCard(props: {
  failedOutcome: FailedOutcome;
  projectExportDefaults: ProjectExportDefaults;
  isExportBlocked: boolean;
  /** Why no export can start while another session is being exported; `undefined`: none is. */
  exportBlockedReason: string | undefined;
  /** What the next attempt deletes from the folder; nothing while it deletes nothing. */
  deletedFilesNote: ReactNode;
  actions: ExportRoomActions;
  headingRef: Ref<HTMLHeadingElement>;
}) {
  const { failedOutcome, projectExportDefaults } = props;
  const repeatedRequest = getRepeatedRequest(failedOutcome, projectExportDefaults);
  const exportFailureDiagnosis = diagnoseExportFailure(
    failedOutcome.error,
    // After “Dieses Mal in 540p ausgeben” the next smaller one is 360p.
    repeatedRequest.overrides?.videoHeight ?? projectExportDefaults.videoHeight,
    projectExportDefaults.video,
    failedOutcome.pathToFix !== null,
  );
  return (
    <StatusCard
      tone="bad"
      role="alert"
      headingRef={props.headingRef}
      heading={
        <Trans comment="Room “Ausgabe”: heading of the card of a failed export">
          Die Ausgabe ist nicht fertig geworden.
        </Trans>
      }
    >
      {exportFailureDiagnosis.isAboutSpace ? (
        <SpaceFailureSentence failedOutcome={failedOutcome} />
      ) : (
        <ErrorNote error={restoreFromWire(failedOutcome.error)} isInsideAlert />
      )}
      <WrittenFilesNote failedOutcome={failedOutcome} />
      {props.deletedFilesNote}
      <StatusCardActions>
        {exportFailureDiagnosis.remedies.map((remedy, remedyIndex) => (
          <RemedyButton
            key={remedy}
            remedy={remedy}
            isMain={remedyIndex === 0}
            repeatedRequest={repeatedRequest}
            exportFailureDiagnosis={exportFailureDiagnosis}
            projectExportDefaults={projectExportDefaults}
            isExportBlocked={props.isExportBlocked}
            onStartExport={props.actions.startExport}
            onShowPathToFix={props.actions.showPathToFix}
          />
        ))}
        <DismissOutcomeButton onDismiss={props.actions.dismissOutcome} />
      </StatusCardActions>
      <ExportBlockedNote exportBlockedReason={props.exportBlockedReason} />
    </StatusCard>
  );
}

/** In a few words why a file was not written, for the list of files: “1,2 GB Platz fehlen”; `null`: nothing to add. */
export function useFailureReason(sessionExportOutcome: SessionExportOutcome | null): string | null {
  const { i18n, t } = useLingui();
  if (sessionExportOutcome?.outcomeKind !== "failed" || sessionExportOutcome.missingBytes === null) return null;
  const missingSize = formatBytes(sessionExportOutcome.missingBytes, i18n.locale);
  return t({
    comment: "Room “Ausgabe”, list of files, behind “nicht geschrieben”; {missingSize}: like “1,2 GB”",
    message: `${missingSize} Platz fehlen`,
  });
}

/**
 * The sentence of a failure about space, in the words of `errors/texts`. A drive that filled up while the montage video
 * was written says so with the missing amount, where the main process could work it out.
 */
function SpaceFailureSentence(props: { failedOutcome: FailedOutcome }) {
  const { i18n } = useLingui();
  const { error, missingBytes } = props.failedOutcome;
  const shownError =
    error.code === DISK_FULL_CODE && missingBytes !== null
      ? { ...error, code: NOT_ENOUGH_SPACE_CODE, params: { missingBytes, forWhat: "montageVideo" } }
      : error;
  return <p>{getShownError(restoreFromWire(shownError), i18n).title}</p>;
}

/** How much of the export lies in the folder, and that the project is untouched. */
function WrittenFilesNote(props: { failedOutcome: FailedOutcome }) {
  const fileCount = props.failedOutcome.exportFiles.length;
  const writtenFileCount = props.failedOutcome.exportFiles.filter(isExportFileInFolder).length;
  return (
    <StatusCardNote>
      {writtenFileCount === 0 ? (
        <Trans comment="Room “Ausgabe”, card of a failed export when nothing was written">
          Es wurde noch nichts in den Ordner geschrieben. Am Projekt hat sich nichts geändert.
        </Trans>
      ) : (
        <Plural
          comment="Room “Ausgabe”, card of a failed export; #, {fileCount}: how many files were written of how many"
          value={writtenFileCount}
          one={`Eine von ${fileCount} Dateien liegt schon im Ordner. Am Projekt hat sich nichts geändert.`}
          other={`# von ${fileCount} Dateien liegen schon im Ordner. Am Projekt hat sich nichts geändert.`}
        />
      )}
    </StatusCardNote>
  );
}
