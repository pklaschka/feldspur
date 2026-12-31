import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { useId, type ReactNode, type Ref } from "react";
import { MINUTE_DURATION_MS } from "@feldspur/core/time";
import type { LastSessionExport, SessionExportOverview } from "../../../../shared/api.ts";
import { formatDateTime } from "../../../i18n/index.ts";
import { Badge, CommandButton, getTooltipProps, LinkButton, Tooltip } from "../../../ui/index.ts";
import { formatStaleReason, formatMissingFiles } from "../texts/staleReasonText.ts";
import { EXPORT_COMMANDS } from "../commands.ts";
import { MontageIdText } from "../montageVideo/MontageIdText.tsx";
import type { ExportRoomActions } from "../exportRoomActions.ts";
import { isOnlyTextChanged } from "../exportRoomState.ts";
import { formatEstimatedDuration } from "../texts/exportTexts.ts";
import { DeletedFilesNote } from "./DeletedFilesNote.tsx";
import { ExportAgainButton } from "./ExportAgainButton.tsx";
import { ExportBlockedNote, StatusCard, StatusCardActions, StatusCardNote, StatusCardSection } from "./StatusCard.tsx";
import styles from "./LastExportCard.module.css";

/**
 * The card of a session whose last export no longer matches (designs `ordner`, `ordner-nur-text`): “Letzte Ausgabe”
 * with the badge “veraltet”, when it was, what changed since, the montage ID of the state as it is with the changed
 * blocks marked, what the next export writes and deletes, the main button “Erneut ausgeben” and “Einmalig in anderen
 * Ordner ausgeben…”;
 * when only text changed and the montage video stays, also “Trotzdem alles neu schreiben”.
 *
 * @param props.timelineOpenWorkNote the sentence about open work on the time axis; nothing while none are open.
 */
export function LastExportCard(props: {
  sessionId: string;
  sessionExportOverview: SessionExportOverview;
  lastExport: LastSessionExport;
  actions: ExportRoomActions;
  isExportBlocked: boolean;
  /** Why “Erneut ausgeben” is off while another session is being exported; `undefined`: it is not. */
  exportBlockedReason: string | undefined;
  timelineOpenWorkNote: ReactNode;
  headingRef: Ref<HTMLHeadingElement>;
}) {
  const { i18n } = useLingui();
  const { lastExport, sessionExportOverview } = props;
  const exportedAtText = formatDateTime(lastExport.exportedAt, i18n.locale);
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
      <StatusCardNote>
        <Trans comment="Room “Ausgabe”, on its own or before further figures: when the last export was made; {exportedAtText}: date and time of day">
          <time dateTime={lastExport.exportedAt}>{exportedAtText}</time> Uhr
        </Trans>
      </StatusCardNote>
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
        <ExportAgainButton />
        <CommandButton command={EXPORT_COMMANDS.chooseOneTimeExportFolder} />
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
      {props.timelineOpenWorkNote}
    </StatusCard>
  );
}

/** The lines below “Seitdem geändert”: one per reason, and one for files gone from the folder. */
function StaleReasonList(props: { lastExport: LastSessionExport; sessionId: string }) {
  const { i18n } = useLingui();
  const { staleReasons, missingFileNames } = props.lastExport;
  const hasMoreSteps = staleReasons.some((staleReason) => staleReason.staleReasonKind === "moreChangeLogSteps");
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

/**
 * The link “Trotzdem alles neu schreiben” with its tooltip: exports everything anew, also the montage video.
 *
 * @param props.renderDurationMs How long rendering the montage video takes; `null`: not known, the tooltip leaves it
 *   out.
 */
function RewriteAllLink(props: { renderDurationMs: number | null; isDisabled: boolean; onRewriteAll: () => void }) {
  const { i18n, t } = useLingui();
  const tooltipId = useId();
  const rewriteDuration =
    props.renderDurationMs === null ? null : formatEstimatedDuration(props.renderDurationMs, i18n);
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
      ) : staleReasons.some(({ staleReasonKind }) => staleReasonKind === "deviceClockChanged") ? (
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
    ({ exportFileKind, nextAction }) => exportFileKind === "montageVideo" && nextAction === "write",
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
    const estimatedDuration = formatEstimatedDuration(
      sessionExportOverview.nextExportDurationMs ?? MINUTE_DURATION_MS,
      i18n,
    );
    return (
      <Plural
        comment="Room “Ausgabe”, below the montage ID when only text changed; #, {fileCount}: how many files are written of how many; {estimatedDuration}: like “1 Minute”"
        value={writtenFileCount}
        one={`Eine von ${fileCount} Dateien wird neu geschrieben, das Montagevideo bleibt liegen. Dauert etwa ${estimatedDuration}.`}
        other={`# von ${fileCount} Dateien werden neu geschrieben, das Montagevideo bleibt liegen. Dauert etwa ${estimatedDuration}.`}
      />
    );
  }
  return (
    <Plural
      comment="Room “Ausgabe”, below the montage ID of a stale export; #, {fileCount}: how many files are written of how many"
      value={writtenFileCount}
      one={`Eine von ${fileCount} Dateien wird neu geschrieben.`}
      other={`# von ${fileCount} Dateien werden neu geschrieben.`}
    />
  );
}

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

/** Whether the next export leaves the montage video of the last one in the folder. */
function isMontageVideoKept(sessionExportOverview: SessionExportOverview): boolean {
  return sessionExportOverview.plannedExportFiles.some(
    ({ exportFileKind, nextAction }) => exportFileKind === "montageVideo" && nextAction === "keep",
  );
}
