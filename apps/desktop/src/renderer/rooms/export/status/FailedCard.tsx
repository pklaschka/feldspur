import { restoreFromWire } from "@feldspur/core/errors";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import type { Ref } from "react";
import type { ProjectExportDefaults, SessionExportRequest, SessionExportOutcome } from "../../../../shared/api.ts";
import { ErrorNote, getShownError } from "../../../errors/index.ts";
import { formatBytes } from "../../../i18n/index.ts";
import { Button } from "../../../ui/index.ts";
import type { ExportRoomActions } from "../exportRoomActions.ts";
import { formatVideoHeight } from "../exportTexts.ts";
import {
  diagnoseExportFailure,
  DISK_FULL_CODE,
  NOT_ENOUGH_SPACE_CODE,
  type ExportFailureDiagnosis,
  type ExportFailureRemedy,
} from "./exportFailureDiagnosis.ts";
import { ExportBlockedNote, StatusCard, StatusCardActions, StatusCardNote } from "./StatusCard.tsx";

/** The export that failed, as the main process answered it. */
type FailedOutcome = Extract<SessionExportOutcome, { kind: "failed" }>;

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
  const writtenFileCount = props.failedOutcome.exportFiles.filter(
    ({ state }) => state === "done" || state === "kept",
  ).length;
  return (
    <StatusCardNote>
      {writtenFileCount === 0 ? (
        <Trans comment="Room “Ausgabe”, card of a failed export when nothing was written">
          Es wurde noch nichts in den Ordner geschrieben. Am Projekt hat sich nichts geändert.
        </Trans>
      ) : (
        <Plural
          comment="Room “Ausgabe”, card of a failed export; #: number of files of the export; {writtenFileCount}: how many were written"
          value={fileCount}
          one={`${writtenFileCount} von # Datei liegt schon im Ordner und bleibt dort. Am Projekt hat sich nichts geändert.`}
          other={`${writtenFileCount} von # Dateien liegen schon im Ordner und bleiben dort. Am Projekt hat sich nichts geändert.`}
        />
      )}
    </StatusCardNote>
  );
}

/** One remedy as a button; the first of the card is its main button. */
function RemedyButton(props: {
  remedy: ExportFailureRemedy;
  isMain: boolean;
  failedOutcome: FailedOutcome;
  exportFailureDiagnosis: ExportFailureDiagnosis;
  projectExportDefaults: ProjectExportDefaults;
  isExportBlocked: boolean;
  onStartExport: (request: SessionExportRequest) => void;
}) {
  const { t } = useLingui();
  const { remedy, failedOutcome, exportFailureDiagnosis } = props;
  const { targetExportDir } = failedOutcome;
  const shared = { variant: props.isMain ? ("primary" as const) : undefined, disabled: props.isExportBlocked };
  if (remedy === "otherDir")
    return (
      <Button {...shared} onClick={() => props.onStartExport({ askForOtherDir: true })}>
        <Trans comment="Room “Ausgabe”, card of a failed export: asks for another folder and exports there">
          In anderen Ordner ausgeben…
        </Trans>
      </Button>
    );
  if (remedy === "retryAfterFreeingSpace")
    return (
      <Button
        {...shared}
        tooltip={
          exportFailureDiagnosis.spaceNeed === "workDir"
            ? t`Wenn du auf dem Systemlaufwerk inzwischen Platz geschaffen hast`
            : t`Wenn du im Ausgabeordner inzwischen Platz geschaffen hast`
        }
        onClick={() => props.onStartExport({ targetExportDir })}
      >
        <Trans comment="Room “Ausgabe”, card of a failed export for lack of space: tries again into the same folder">
          Platz geschaffen, erneut versuchen
        </Trans>
      </Button>
    );
  if (remedy === "smallerVideo" && exportFailureDiagnosis.smallerVideoHeight !== null) {
    const smallerVideoHeight = exportFailureDiagnosis.smallerVideoHeight;
    const smallerHeightName = formatVideoHeight(smallerVideoHeight);
    const defaultHeightName = formatVideoHeight(props.projectExportDefaults.videoHeight);
    return (
      <Button
        {...shared}
        tooltip={t({
          comment: "Room “Ausgabe”, tooltip of “Dieses Mal in 540p ausgeben”; {defaultHeightName}: like 720p",
          message: `Die Vorgabe für die anderen Einsätze bleibt bei ${defaultHeightName}.`,
        })}
        onClick={() => props.onStartExport({ targetExportDir, overrides: { videoHeight: smallerVideoHeight } })}
      >
        <Trans comment="Room “Ausgabe”, card of a failed export for lack of space: exports once in a smaller resolution; {smallerHeightName}: like 540p">
          Dieses Mal in {smallerHeightName} ausgeben
        </Trans>
      </Button>
    );
  }
  return (
    <Button {...shared} onClick={() => props.onStartExport({ targetExportDir })}>
      <Trans comment="Room “Ausgabe”, card of a failed export: tries again into the same folder">
        Erneut versuchen
      </Trans>
    </Button>
  );
}

/**
 * The card of a failed export (design `ordner-fehler`), with a border in the bad colour and read out when it
 * appears: “Die Ausgabe ist nicht fertig geworden.”, the reason in the words of the error (for
 * lack of space only the sentence, otherwise also its details), how many files already lie in the folder, and the ways
 * out one below the other, which depend on the reason. The cross closes the card.
 */
export function FailedCard(props: {
  failedOutcome: FailedOutcome;
  projectExportDefaults: ProjectExportDefaults;
  isExportBlocked: boolean;
  /** Why no export can start while another session is being exported; `undefined`: none is. */
  exportBlockedReason: string | undefined;
  actions: ExportRoomActions;
  headingRef: Ref<HTMLHeadingElement>;
}) {
  const { failedOutcome, projectExportDefaults } = props;
  const exportFailureDiagnosis = diagnoseExportFailure(
    failedOutcome.error,
    projectExportDefaults.videoHeight,
    projectExportDefaults.video,
  );
  return (
    <StatusCard
      tone="bad"
      role="alert"
      headingRef={props.headingRef}
      onDismiss={props.actions.dismissOutcome}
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
      <StatusCardActions>
        {exportFailureDiagnosis.remedies.map((remedy, remedyIndex) => (
          <RemedyButton
            key={remedy}
            remedy={remedy}
            isMain={remedyIndex === 0}
            failedOutcome={failedOutcome}
            exportFailureDiagnosis={exportFailureDiagnosis}
            projectExportDefaults={projectExportDefaults}
            isExportBlocked={props.isExportBlocked}
            onStartExport={props.actions.startExport}
          />
        ))}
      </StatusCardActions>
      <ExportBlockedNote exportBlockedReason={props.exportBlockedReason} />
    </StatusCard>
  );
}

/** In a few words why a file was not written, for the list of files: “1,2 GB Platz fehlen”; `null`: nothing to add. */
export function useFailureReason(sessionExportOutcome: SessionExportOutcome | null): string | null {
  const { i18n, t } = useLingui();
  if (sessionExportOutcome?.kind !== "failed" || sessionExportOutcome.missingBytes === null) return null;
  const missingSize = formatBytes(sessionExportOutcome.missingBytes, i18n.locale);
  return t({
    comment: "Room “Ausgabe”, list of files, behind “nicht geschrieben”; {missingSize}: like “1,2 GB”",
    message: `${missingSize} Platz fehlen`,
  });
}
