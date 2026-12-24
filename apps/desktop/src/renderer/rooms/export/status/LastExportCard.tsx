import { msg } from "@lingui/core/macro";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { useId, type ReactNode, type Ref } from "react";
import { MINUTE_DURATION_MS } from "@feldspur/core/time";
import type { LastSessionExport, PlannedExportFile, SessionExportOverview } from "../../../../shared/api.ts";
import { formatBytes, formatDateTime, formatLabelList } from "../../../i18n/index.ts";
import { Badge, CommandButton, getTooltipProps, LinkButton, Tooltip } from "../../../ui/index.ts";
import { formatStaleReason, formatMissingFiles } from "../staleReasonText.ts";
import { EXPORT_COMMANDS } from "../commands.ts";
import { MontageIdText } from "../MontageIdText.tsx";
import { EXPORT_FILE_ROWS } from "../exportFileRows.ts";
import type { ExportRoomActions } from "../exportRoomActions.ts";
import { isOnlyTextChanged } from "../exportRoomState.ts";
import { formatEstimatedMinutes } from "../exportTexts.ts";
import { ExportBlockedNote, StatusCard, StatusCardActions, StatusCardNote, StatusCardSection } from "./StatusCard.tsx";
import styles from "./LastExportCard.module.css";

/** How many files the next export writes, and how many it handles at all (written or left in the folder). */
function countNextExportFiles(sessionExportOverview: SessionExportOverview) {
  const handledFiles = sessionExportOverview.plannedExportFiles.filter(
    ({ nextAction }) => nextAction === "write" || nextAction === "keep",
  );
  return {
    fileCount: handledFiles.length,
    writtenFileCount: handledFiles.filter(({ nextAction }) => nextAction === "write").length,
  };
}

/** The lines below “Seitdem geändert”: one per reason, and one for files gone from the folder. */
function StaleReasonList(props: { lastExport: LastSessionExport; sessionId: string }) {
  const { i18n } = useLingui();
  const { staleReasons, missingFileNames } = props.lastExport;
  const hasMoreSteps = staleReasons.some((staleReason) => staleReason.kind === "moreChangeLogSteps");
  return (
    <ul className={styles.changeReasonList}>
      {staleReasons.map((staleReason, reasonIndex) => (
        // The reasons of one answer keep their order.
        // oxlint-disable-next-line react/no-array-index-key
        <li key={reasonIndex}>{formatStaleReason(staleReason, i18n)}</li>
      ))}
      {missingFileNames.length > 0 && <li>{formatMissingFiles(props.lastExport, i18n)}</li>}
      {hasMoreSteps && (
        <li>
          <Link to="/project/log" search={{ session: props.sessionId }}>
            <Trans comment="Room “Ausgabe”, below “Seitdem geändert”: link to the change log of the project">
              Im Änderungsprotokoll ansehen
            </Trans>
          </Link>
        </li>
      )}
    </ul>
  );
}

/** Whether the next export leaves the montage video of the last one in the folder. */
const isMontageVideoKept = (sessionExportOverview: SessionExportOverview): boolean =>
  sessionExportOverview.plannedExportFiles.some(
    ({ kind, nextAction }) => kind === "montageVideo" && nextAction === "keep",
  );

/** What the difference between the last montage ID and the one now says; an export up to v0.5.0 has no last one. */
function MontageIdDifferenceSentence(props: { lastExport: LastSessionExport }) {
  const { montageId: previousMontageId, montageIdChange, staleReasons } = props.lastExport;
  if (previousMontageId === "") return null;
  if (!montageIdChange.videoBlocks && !montageIdChange.textBlock)
    return (
      <Trans comment="Room “Ausgabe”, below the montage ID of a stale export whose ID did not change">
        Die Montage-ID bleibt dieselbe.
      </Trans>
    );
  return (
    <>
      <Trans comment="Room “Ausgabe”, below the montage ID of a stale export; {previousMontageId}: the ID of the last export">
        Bisher {previousMontageId}.
      </Trans>{" "}
      {!montageIdChange.videoBlocks ? (
        <Trans comment="Room “Ausgabe”, below the montage ID when only its third block changed">
          Nur Text hat sich geändert, also nur der dritte Block.
        </Trans>
      ) : staleReasons.some(({ kind }) => kind === "deviceClockChanged") ? (
        <Trans comment="Room “Ausgabe”, below the montage ID when its video part changed after a device clock was set anew">
          Eine Uhr wurde korrigiert, Aufnahmen liegen jetzt anders.
        </Trans>
      ) : (
        <Trans comment="Room “Ausgabe”, below the montage ID when its video part changed">
          Aufnahmen liegen jetzt anders.
        </Trans>
      )}
    </>
  );
}

/** What the next export writes: everything because the montage changed, only the texts, or some of the files. */
function NextExportScopeSentence(props: {
  sessionExportOverview: SessionExportOverview;
  lastExport: LastSessionExport;
}) {
  const { i18n } = useLingui();
  const { lastExport, sessionExportOverview } = props;
  const { fileCount, writtenFileCount } = countNextExportFiles(sessionExportOverview);
  const isMontageVideoWritten = sessionExportOverview.plannedExportFiles.some(
    ({ kind, nextAction }) => kind === "montageVideo" && nextAction === "write",
  );
  if (
    lastExport.montageId !== "" &&
    lastExport.montageIdChange.videoBlocks &&
    isMontageVideoWritten &&
    writtenFileCount === fileCount
  )
    return (
      <Plural
        comment="Room “Ausgabe”, below the montage ID when the video part of the ID changed; #: number of files of the export"
        value={fileCount}
        one="Deshalb wird die Datei neu geschrieben."
        other="Deshalb werden alle # Dateien neu geschrieben, auch das Montagevideo. Hätte sich nur Text geändert, bliebe das Montagevideo liegen."
      />
    );
  if (isOnlyTextChanged(lastExport) && isMontageVideoKept(sessionExportOverview)) {
    const estimatedDuration = formatEstimatedMinutes(
      sessionExportOverview.nextExportDurationMs ?? MINUTE_DURATION_MS,
      i18n,
    );
    return (
      <Trans comment="Room “Ausgabe”, below the montage ID when only text changed; {writtenFileCount}, {fileCount}: numbers of files; {estimatedDuration}: like “1 Minute”">
        {writtenFileCount} von {fileCount} Dateien werden neu geschrieben, das Montagevideo bleibt liegen. Dauert etwa{" "}
        {estimatedDuration}.
      </Trans>
    );
  }
  return (
    <Trans comment="Room “Ausgabe”, below the montage ID of a stale export; {writtenFileCount}, {fileCount}: numbers of files">
      {writtenFileCount} von {fileCount} Dateien werden neu geschrieben.
    </Trans>
  );
}

/**
 * The link “Trotzdem alles neu schreiben” with its tooltip: exports everything anew, also the montage video.
 *
 * @param props.renderDurationMs How long rendering the montage video takes; `null`: not known, the tooltip leaves it out.
 */
function RewriteAllLink(props: { renderDurationMs: number | null; isDisabled: boolean; onRewriteAll: () => void }) {
  const { i18n, t } = useLingui();
  const tooltipId = useId();
  const rewriteDuration = props.renderDurationMs === null ? null : formatEstimatedMinutes(props.renderDurationMs, i18n);
  return (
    <>
      <LinkButton disabled={props.isDisabled} onClick={props.onRewriteAll} {...getTooltipProps(tooltipId, true)}>
        <Trans comment="Room “Ausgabe”: link below “Erneut ausgeben” when only text changed and the montage video would stay">
          Trotzdem alles neu schreiben
        </Trans>
      </LinkButton>
      <Tooltip id={tooltipId} describes>
        {rewriteDuration
          ? t({
              comment:
                "Room “Ausgabe”, tooltip of “Trotzdem alles neu schreiben”; {rewriteDuration}: like “19 Minuten”",
              message: `Schreibt auch das Montagevideo neu, etwa ${rewriteDuration}`,
            })
          : t({
              comment: "Room “Ausgabe”, tooltip of “Trotzdem alles neu schreiben” while no duration is known",
              message: "Schreibt auch das Montagevideo neu",
            })}
      </Tooltip>
    </>
  );
}

/** The copies of the originals as the sentence on what is deleted names them: never the originals themselves. */
const COPIES_OF_ORIGINALS_TEXT = msg({
  comment: "Room “Ausgabe”, in the list of what the next export deletes from the folder",
  message: "Kopien der Originale und der Projektdatei",
});

/**
 * What the next export deletes from the folder because it is no longer chosen, with its size; nothing while it deletes
 * nothing.
 */
function DeletedFilesNote(props: { plannedExportFiles: readonly PlannedExportFile[] }) {
  const { i18n, t } = useLingui();
  const deletedFiles = props.plannedExportFiles.filter(({ nextAction }) => nextAction === "remove");
  if (deletedFiles.length === 0) return null;
  const deletedFileList = formatLabelList(
    deletedFiles.map(({ kind }) => t(kind === "originals" ? COPIES_OF_ORIGINALS_TEXT : EXPORT_FILE_ROWS[kind].name)),
    i18n.locale,
  );
  const deletedSize = formatBytes(
    deletedFiles.reduce((byteSum, { sizeBytes }) => byteSum + (sizeBytes ?? 0), 0),
    i18n.locale,
  );
  return (
    <p className={styles.deletedFilesNote}>
      <Trans comment="Room “Ausgabe”, card “Letzte Ausgabe”, above “Erneut ausgeben”; {deletedFileList}: names of files like “Montagevideo und Viewer”; {deletedSize}: like “2,1 GB”">
        Dabei wird aus dem Ordner gelöscht: {deletedFileList} ({deletedSize}).
      </Trans>
    </p>
  );
}

/** “Montage-ID dieses Stands”: the ID of the session as it is now with the changed blocks marked, and what follows. */
function MontageIdSection(props: { sessionExportOverview: SessionExportOverview; lastExport: LastSessionExport }) {
  const { sessionExportOverview, lastExport } = props;
  return (
    <StatusCardSection
      caption={
        <Trans comment="Room “Ausgabe”: caption above the montage ID of the session as it is now">
          Montage-ID dieses Stands
        </Trans>
      }
    >
      <MontageIdText montageId={sessionExportOverview.montageId} previousMontageId={lastExport.montageId} />
      <StatusCardNote>
        <MontageIdDifferenceSentence lastExport={lastExport} />{" "}
        <NextExportScopeSentence sessionExportOverview={sessionExportOverview} lastExport={lastExport} />
      </StatusCardNote>
    </StatusCardSection>
  );
}

/**
 * The card of a session whose last export no longer matches (designs `ordner`, `ordner-nur-text`): “Letzte Ausgabe”
 * with the badge “veraltet”, when it was, what changed since, the montage ID of the state as it is with the changed
 * blocks marked, what the next export writes and deletes, the main button “Erneut ausgeben” and “In anderen Ordner ausgeben…”;
 * when only text changed and the montage video stays, also “Trotzdem alles neu schreiben”.
 *
 * @param props.openPointsNote The sentence about open points of the time axis; nothing while none are open.
 */
export function LastExportCard(props: {
  sessionId: string;
  sessionExportOverview: SessionExportOverview;
  lastExport: LastSessionExport;
  actions: ExportRoomActions;
  isExportBlocked: boolean;
  /** Why “Erneut ausgeben” is off while another session is being exported; `undefined`: it is not. */
  exportBlockedReason: string | undefined;
  openPointsNote: ReactNode;
  headingRef: Ref<HTMLHeadingElement>;
}) {
  const { i18n } = useLingui();
  const { lastExport, sessionExportOverview } = props;
  return (
    <StatusCard
      className={styles.lastExportCard}
      headingRef={props.headingRef}
      heading={<Trans comment="Room “Ausgabe”: heading of the card about the last export">Letzte Ausgabe</Trans>}
      badge={
        <Badge tone="warn">
          <Trans comment="Room “Ausgabe”: badge at “Letzte Ausgabe” when it no longer matches the session">
            veraltet
          </Trans>
        </Badge>
      }
    >
      <StatusCardNote>{formatDateTime(lastExport.exportedAt, i18n.locale)}</StatusCardNote>
      <StatusCardSection
        caption={
          <Trans comment="Room “Ausgabe”: caption above the list of what changed since the last export">
            Seitdem geändert
          </Trans>
        }
      >
        <StaleReasonList lastExport={lastExport} sessionId={props.sessionId} />
      </StatusCardSection>
      <MontageIdSection sessionExportOverview={sessionExportOverview} lastExport={lastExport} />
      <DeletedFilesNote plannedExportFiles={sessionExportOverview.plannedExportFiles} />
      <StatusCardActions>
        <CommandButton command={EXPORT_COMMANDS.startExport} variant="primary">
          <Trans comment="Room “Ausgabe”: main button of a session that was exported before">Erneut ausgeben</Trans>
        </CommandButton>
        <CommandButton command={EXPORT_COMMANDS.exportIntoOtherDir} />
      </StatusCardActions>
      <ExportBlockedNote exportBlockedReason={props.exportBlockedReason} />
      {isOnlyTextChanged(lastExport) && isMontageVideoKept(sessionExportOverview) && (
        <StatusCardNote>
          <RewriteAllLink
            isDisabled={props.isExportBlocked}
            renderDurationMs={sessionExportOverview.montageVideoEstimate.renderDurationMs}
            onRewriteAll={() => props.actions.startExport({ rewriteAll: true })}
          />
        </StatusCardNote>
      )}
      {props.openPointsNote}
    </StatusCard>
  );
}
