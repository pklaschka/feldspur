import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { useId, type ReactNode, type Ref } from "react";
import { MINUTE_DURATION_MS } from "@feldspur/core/time";
import type { LastSessionExport, SessionOutputOverview } from "../../../../shared/api.ts";
import { formatDateTime } from "../../../i18n/index.ts";
import { Badge, CommandButton, getTooltipProps, LinkButton, Tooltip } from "../../../ui/index.ts";
import { formatChangeReason, formatMissingFiles } from "../changeReasonText.ts";
import { OUTPUT_COMMANDS } from "../commands.ts";
import { MontageIdText } from "../MontageIdText.tsx";
import type { OutputRoomActions } from "../outputRoomActions.ts";
import { isOnlyTextChanged } from "../outputState.ts";
import { formatEstimatedMinutes } from "../outputTexts.ts";
import { ExportBlockedNote, StatusCard, StatusCardActions, StatusCardNote, StatusCardSection } from "./StatusCard.tsx";
import styles from "./LastExportCard.module.css";

/** How many files the next export writes, and how many it handles at all (written or left in the folder). */
function countNextExportFiles(sessionOutputOverview: SessionOutputOverview) {
  const handledFiles = sessionOutputOverview.plannedExportFiles.filter(
    ({ nextAction }) => nextAction === "write" || nextAction === "keep",
  );
  return {
    fileCount: handledFiles.length,
    writtenFileCount: handledFiles.filter(({ nextAction }) => nextAction === "write").length,
  };
}

/** The lines below “Seitdem geändert”: one per reason, and one for files gone from the folder. */
function ChangeReasonList(props: { lastExport: LastSessionExport; sessionId: string }) {
  const { i18n } = useLingui();
  const { changeReasons, missingFileNames } = props.lastExport;
  const hasMoreSteps = changeReasons.some((changeReason) => changeReason.kind === "moreChangeLogSteps");
  return (
    <ul className={styles.changeReasonList}>
      {changeReasons.map((changeReason, reasonIndex) => (
        // The reasons of one answer keep their order.
        // oxlint-disable-next-line react/no-array-index-key
        <li key={reasonIndex}>{formatChangeReason(changeReason, i18n)}</li>
      ))}
      {missingFileNames.length > 0 && <li>{formatMissingFiles(missingFileNames.length, i18n)}</li>}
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

/**
 * The sentences below the montage ID of a stale export: the ID of the last export, and what follows from the
 * difference for the next one (everything is written anew, or only the texts while the montage video stays).
 */
function MontageIdChangeNote(props: { sessionOutputOverview: SessionOutputOverview; lastExport: LastSessionExport }) {
  const { i18n } = useLingui();
  const { lastExport, sessionOutputOverview } = props;
  const { fileCount, writtenFileCount } = countNextExportFiles(sessionOutputOverview);
  const previousMontageId = lastExport.montageId;
  const hasPreviousId = previousMontageId !== "";
  if (lastExport.montageIdChange.videoBlocks)
    return (
      <StatusCardNote>
        {hasPreviousId && (
          <Trans comment="Room “Ausgabe”, below the montage ID of a stale export; {previousMontageId}: the ID of the last export">
            Bisher {previousMontageId}.
          </Trans>
        )}{" "}
        {lastExport.changeReasons.some(({ kind }) => kind === "deviceClockChanged") ? (
          <Trans comment="Room “Ausgabe”, below the montage ID when its video part changed after a device clock was set anew">
            Eine Uhr wurde korrigiert, Aufnahmen liegen jetzt anders.
          </Trans>
        ) : (
          <Trans comment="Room “Ausgabe”, below the montage ID when its video part changed">
            Aufnahmen liegen jetzt anders.
          </Trans>
        )}{" "}
        <Plural
          comment="Room “Ausgabe”, below the montage ID when the video part of the ID changed; #: number of files of the export"
          value={fileCount}
          one="Deshalb wird die Datei neu geschrieben."
          other="Deshalb werden alle # Dateien neu geschrieben, auch das Montagevideo. Hätte sich nur Text geändert, bliebe das Montagevideo liegen."
        />
      </StatusCardNote>
    );
  if (isOnlyTextChanged(lastExport)) {
    const estimatedDuration = formatEstimatedMinutes(
      sessionOutputOverview.nextExportDurationMs ?? MINUTE_DURATION_MS,
      i18n,
    );
    return (
      <StatusCardNote>
        {hasPreviousId && (
          <Trans comment="Room “Ausgabe”, below the montage ID of a stale export; {previousMontageId}: the ID of the last export">
            Bisher {previousMontageId}.
          </Trans>
        )}{" "}
        <Trans comment="Room “Ausgabe”, below the montage ID when only its third block changed; {writtenFileCount}, {fileCount}: numbers of files; {estimatedDuration}: like “1 Minute”">
          Nur Text hat sich geändert, also nur der dritte Block. {writtenFileCount} von {fileCount} Dateien werden neu
          geschrieben, das Montagevideo bleibt liegen. Dauert etwa {estimatedDuration}.
        </Trans>
      </StatusCardNote>
    );
  }
  return (
    <StatusCardNote>
      <Trans comment="Room “Ausgabe”, below the montage ID of a stale export whose ID did not change; {writtenFileCount}, {fileCount}: numbers of files">
        Die Montage-ID bleibt dieselbe. {writtenFileCount} von {fileCount} Dateien werden neu geschrieben.
      </Trans>
    </StatusCardNote>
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

/** “Montage-ID dieses Stands”: the ID of the session as it is now with the changed blocks marked, and what follows. */
function MontageIdSection(props: { sessionOutputOverview: SessionOutputOverview; lastExport: LastSessionExport }) {
  const { sessionOutputOverview, lastExport } = props;
  return (
    <StatusCardSection
      caption={
        <Trans comment="Room “Ausgabe”: caption above the montage ID of the session as it is now">
          Montage-ID dieses Stands
        </Trans>
      }
    >
      <MontageIdText montageId={sessionOutputOverview.montageId} previousMontageId={lastExport.montageId} />
      <MontageIdChangeNote sessionOutputOverview={sessionOutputOverview} lastExport={lastExport} />
    </StatusCardSection>
  );
}

/**
 * The card of a session whose last export no longer matches (designs `ordner`, `ordner-nur-text`): “Letzte Ausgabe”
 * with the badge “veraltet”, when it was, what changed since, the montage ID of the state as it is with the changed
 * blocks marked, what the next export writes, the main button “Erneut ausgeben” and “In anderen Ordner ausgeben…”;
 * when only text changed, also “Trotzdem alles neu schreiben”.
 *
 * @param props.openPointsNote The sentence about open points of the time axis; nothing while none are open.
 */
export function LastExportCard(props: {
  sessionId: string;
  sessionOutputOverview: SessionOutputOverview;
  lastExport: LastSessionExport;
  actions: OutputRoomActions;
  isExportBlocked: boolean;
  /** Why “Erneut ausgeben” is off while another session is being exported; `undefined`: it is not. */
  exportBlockedReason: string | undefined;
  openPointsNote: ReactNode;
  headingRef: Ref<HTMLHeadingElement>;
}) {
  const { i18n } = useLingui();
  const { lastExport, sessionOutputOverview } = props;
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
        <ChangeReasonList lastExport={lastExport} sessionId={props.sessionId} />
      </StatusCardSection>
      <MontageIdSection sessionOutputOverview={sessionOutputOverview} lastExport={lastExport} />
      <StatusCardActions>
        <CommandButton command={OUTPUT_COMMANDS.startExport} variant="primary">
          <Trans comment="Room “Ausgabe”: main button of a session that was exported before">Erneut ausgeben</Trans>
        </CommandButton>
        <CommandButton command={OUTPUT_COMMANDS.exportIntoOtherDir} />
      </StatusCardActions>
      <ExportBlockedNote exportBlockedReason={props.exportBlockedReason} />
      {isOnlyTextChanged(lastExport) && (
        <StatusCardNote>
          <RewriteAllLink
            isDisabled={props.isExportBlocked}
            renderDurationMs={sessionOutputOverview.montageVideoEstimate.renderDurationMs}
            onRewriteAll={() => props.actions.startExport({ rewriteAll: true })}
          />
        </StatusCardNote>
      )}
      {props.openPointsNote}
    </StatusCard>
  );
}
