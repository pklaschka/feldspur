import { useLingui } from "@lingui/react/macro";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import type { ProjectExportDefaults, ExportRun, SessionExportOverview, SessionView } from "../../../shared/api.ts";
import { getProjectQuery, usePlatform } from "../../platform/index.ts";
import { ExportFileList } from "./ExportFileList.tsx";
import { getExportFileListRows } from "./exportFileListRows.ts";
import { MontageVideoSettings } from "./MontageVideoSettings.tsx";
import { OriginalsCheckedRow } from "./OriginalsCheckedRow.tsx";
import { ExportFolderBar } from "./ExportFolderBar.tsx";
import { getExportRoomState, getShownExport, type ExportRoomState } from "./exportRoomState.ts";
import { ExportStatusColumn } from "./ExportStatusColumn.tsx";
import { useFailureReason } from "./status/FailedCard.tsx";
import { useCitation } from "./useCitation.ts";
import { useProjectExportDefaults } from "./useProjectExportDefaults.ts";
import { useExportFolderCheck } from "./useExportFolderCheck.ts";
import { useExportRoomActions } from "./useExportRoomActions.ts";
import { useSessionExport } from "./useSessionExport.ts";

/** What the room's content is drawn from. */
interface ExportRoomContentProps {
  sessionView: SessionView;
  sessionExportOverview: SessionExportOverview;
  /** Id for the heading “Ausgabeordner”, which names the room. */
  headingId: string;
  /** Open work items of the time axis. */
  timelineOpenWorkCount: number;
  onShowOpenWork: () => void;
}

/**
 * Moves the focus to the heading of the status card when an export of this session starts or ends, and when another
 * folder is chosen for the next export or given up again, so screen readers read the new card and the keyboard goes on
 * from there.
 *
 * @returns The ref for the heading.
 */
function useFocusOnCardChange(exportRoomState: ExportRoomState) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const { roomStateKind } = exportRoomState;
  // Every other state counts as one: a change of the choice must not take the focus from the checkbox.
  const focusedRoomStateKind = roomStateKind === "running" || roomStateKind === "oneTime" ? roomStateKind : null;
  const previousFocusedRoomStateKindRef = useRef(focusedRoomStateKind);
  // Syncs the focus with the room's state: when “running” or “oneTime” begins or ends, the card's heading takes the
  // focus. An effect, because the new card must be in the page before it can be focused.
  useEffect(() => {
    if (previousFocusedRoomStateKindRef.current === focusedRoomStateKind) return;
    previousFocusedRoomStateKindRef.current = focusedRoomStateKind;
    headingRef.current?.focus();
  }, [focusedRoomStateKind]);
  return headingRef;
}

/**
 * Why “Ausgeben” is off while something else is being exported: “Es läuft schon eine Ausgabe: Wochenmarkt”.
 *
 * @param otherExportRun The export that is not this session's; `null`: none runs.
 * @returns `undefined` while nothing else is exported.
 */
function useExportBlockedReason(otherExportRun: ExportRun | null): string | undefined {
  const { t } = useLingui();
  const { data: project } = useSuspenseQuery(getProjectQuery(usePlatform()));
  if (!otherExportRun) return undefined;
  const sessionTitle = project?.sessions.find((session) => session.id === otherExportRun.sessionId)?.title;
  // Between two sessions of “Alle Einsätze ausgeben” there is none to name.
  if (!sessionTitle) return t`Es läuft schon eine Ausgabe.`;
  return t({
    comment: "Room “Ausgabe”, at the disabled button “Ausgeben”; {sessionTitle}: the session being exported",
    message: `Es läuft schon eine Ausgabe: ${sessionTitle}`,
  });
}

/** The row “Originale geprüft” of the list, while an export runs and directly after it; nothing otherwise. */
function getOriginalsCheckedRow(exportRoomState: ExportRoomState) {
  if (exportRoomState.roomStateKind === "running") {
    const { originalsCheckCounts, exportProgress } = exportRoomState.exportRun;
    if (!originalsCheckCounts && exportProgress?.step !== "originalsCheck") return undefined;
    return <OriginalsCheckedRow originalsCheckCounts={originalsCheckCounts} exportProgress={exportProgress} />;
  }
  const originalsCheckCounts =
    exportRoomState.roomStateKind === "current" ? (exportRoomState.writtenOutcome?.originalsCheckCounts ?? null) : null;
  return originalsCheckCounts ? (
    <OriginalsCheckedRow originalsCheckCounts={originalsCheckCounts} exportProgress={null} />
  ) : undefined;
}

/** The list of files as the room's state shows it, with the row “Originale geprüft” and the video settings. */
function ExportRoomFileList(props: {
  exportRoomState: ExportRoomState;
  sessionExportOverview: SessionExportOverview;
  projectExportDefaults: ProjectExportDefaults;
  exportRun: ExportRun | null;
  isStarting: boolean;
  onChangeProjectExportDefaults: (patch: Partial<ProjectExportDefaults>) => void;
}) {
  const { exportRoomState, sessionExportOverview, projectExportDefaults } = props;
  const failureReason = useFailureReason(
    exportRoomState.roomStateKind === "stopped" ? exportRoomState.sessionExportOutcome : null,
  );
  return (
    <ExportFileList
      exportFileListRows={getExportFileListRows(exportRoomState, sessionExportOverview.plannedExportFiles)}
      sessionExportOverview={sessionExportOverview}
      projectExportDefaults={projectExportDefaults}
      isRealtime={projectExportDefaults.realtime || !sessionExportOverview.formsEpisodes}
      montagePosition={props.exportRun?.exportProgress?.montagePosition ?? null}
      failureReason={failureReason}
      isChoiceDisabled={exportRoomState.roomStateKind === "nothingToExport" || props.isStarting}
      onChangeProjectExportDefaults={props.onChangeProjectExportDefaults}
      originalsCheckedRow={getOriginalsCheckedRow(exportRoomState)}
      montageVideoSettings={
        exportRoomState.roomStateKind === "nothingToExport" ? undefined : (
          <MontageVideoSettings
            projectExportDefaults={projectExportDefaults}
            montageVideoSizeBytes={sessionExportOverview.montageVideoEstimate.sizeBytes}
            formsEpisodes={sessionExportOverview.formsEpisodes}
            isAlwaysOpen={getShownExport(exportRoomState, sessionExportOverview) === null}
            onChangeProjectExportDefaults={props.onChangeProjectExportDefaults}
          />
        )
      }
    />
  );
}

/**
 * Everything the room “Ausgabe” shows once it knows the session's overview: the bar “Ausgabeordner”, the list of
 * files with the video settings and the status column. It follows the running export and the running folder check,
 * chooses the room's state, and attaches the room's commands.
 */
export function ExportRoomContent(props: ExportRoomContentProps) {
  const { sessionView, sessionExportOverview } = props;
  const sessionId = sessionView.session.id;
  const { projectExportDefaults, changeProjectExportDefaults, chooseExportFolder } = useProjectExportDefaults();
  const sessionExport = useSessionExport(sessionId);
  const exportFolderCheck = useExportFolderCheck();
  const { exportRun, sessionExportOutcome } = sessionExport;
  const exportRoomState = getExportRoomState(
    sessionId,
    sessionExportOverview,
    exportRun,
    sessionExportOutcome,
    projectExportDefaults.exportFolder,
  );
  const shownExport = getShownExport(exportRoomState, sessionExportOverview);
  const { citation, citedMoment } = useCitation(sessionView, sessionExportOverview, shownExport);
  const actions = useExportRoomActions({
    sessionId,
    exportRoomState,
    sessionExportOverview,
    shownExport,
    projectExportDefaults,
    sessionExport,
    exportFolderCheck,
    citation,
    chooseExportFolder,
    onShowOpenWork: props.onShowOpenWork,
  });
  const headingRef = useFocusOnCardChange(exportRoomState);
  const isExportBlocked = exportRun !== null || sessionExport.isStarting;
  const exportBlockedReason = useExportBlockedReason(exportRoomState.roomStateKind === "running" ? null : exportRun);
  return (
    <>
      <ExportFolderBar sessionExportOverview={sessionExportOverview} headingId={props.headingId} />
      <ExportRoomFileList
        exportRoomState={exportRoomState}
        sessionExportOverview={sessionExportOverview}
        projectExportDefaults={projectExportDefaults}
        exportRun={exportRun}
        isStarting={sessionExport.isStarting}
        onChangeProjectExportDefaults={changeProjectExportDefaults}
      />
      <ExportStatusColumn
        exportRoomState={exportRoomState}
        sessionView={sessionView}
        sessionExportOverview={sessionExportOverview}
        projectExportDefaults={projectExportDefaults}
        isExportBlocked={isExportBlocked}
        exportBlockedReason={exportBlockedReason}
        citation={citation}
        citedMoment={citedMoment}
        timelineOpenWorkCount={props.timelineOpenWorkCount}
        exportFolderCheckRun={exportFolderCheck.exportFolderCheckRun}
        onCancelFolderCheck={exportFolderCheck.cancelExportFolderCheck}
        actions={actions}
        headingRef={headingRef}
      />
    </>
  );
}
