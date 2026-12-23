import { useLingui } from "@lingui/react/macro";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import type { ExportDefaults, OutputRun, SessionOutputOverview, SessionView } from "../../../shared/api.ts";
import { getProjectQuery, usePlatform } from "../../platform/index.ts";
import { ExportFileList } from "./ExportFileList.tsx";
import { getExportFileListRows } from "./exportFileListRows.ts";
import { MontageVideoSettings } from "./MontageVideoSettings.tsx";
import { OriginalsCheckedRow } from "./OriginalsCheckedRow.tsx";
import { OutputDirBar } from "./OutputDirBar.tsx";
import { getOutputRoomState, type OutputRoomState } from "./outputState.ts";
import { OutputStatusColumn } from "./OutputStatusColumn.tsx";
import { useFailureReason } from "./status/FailedCard.tsx";
import { useCitation } from "./useCitation.ts";
import { useExportDefaults } from "./useExportDefaults.ts";
import { useOutputFolderCheck } from "./useOutputFolderCheck.ts";
import { useOutputRoomActions } from "./useOutputRoomActions.ts";
import { useSessionExport } from "./useSessionExport.ts";

/** What the room's content is drawn from. */
interface OutputRoomContentProps {
  sessionView: SessionView;
  sessionOutputOverview: SessionOutputOverview;
  /** Id for the heading “Ausgabeordner”, which names the room. */
  headingId: string;
  /** Open work items of the time axis. */
  openPointCount: number;
  onShowOpenWork: () => void;
}

/**
 * Moves the focus to the heading of the status card when an export of this session starts or ends, so screen readers
 * read the new card and the keyboard goes on from there.
 *
 * @returns The ref for the heading.
 */
function useFocusOnRunChange(outputRoomState: OutputRoomState) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const isRunning = outputRoomState.kind === "running";
  const wasRunningRef = useRef(isRunning);
  // Syncs the focus with the room's state: when “running” begins or ends, the card's heading takes the focus. An
  // effect, because the new card must be in the page before it can be focused.
  useEffect(() => {
    if (wasRunningRef.current === isRunning) return;
    wasRunningRef.current = isRunning;
    headingRef.current?.focus();
  }, [isRunning]);
  return headingRef;
}

/**
 * Why “Ausgeben” is off while something else is being exported: “Es läuft schon eine Ausgabe: Wochenmarkt”.
 *
 * @param otherOutputRun The export that is not this session's; `null`: none runs.
 * @returns `undefined` while nothing else is exported.
 */
function useExportBlockedReason(otherOutputRun: OutputRun | null): string | undefined {
  const { t } = useLingui();
  const { data: project } = useSuspenseQuery(getProjectQuery(usePlatform()));
  if (!otherOutputRun) return undefined;
  const sessionTitle = project?.sessions.find((session) => session.id === otherOutputRun.sessionId)?.title;
  // Between two sessions of “Alle Einsätze ausgeben” there is none to name.
  if (!sessionTitle) return t`Es läuft schon eine Ausgabe.`;
  return t({
    comment: "Room “Ausgabe”, at the disabled button “Ausgeben”; {sessionTitle}: the session being exported",
    message: `Es läuft schon eine Ausgabe: ${sessionTitle}`,
  });
}

/** The row “Originale geprüft” of the list, while an export runs and directly after it; nothing otherwise. */
function getOriginalsCheckedRow(outputRoomState: OutputRoomState) {
  if (outputRoomState.kind === "running") {
    const { originalsCheckCounts, exportProgress } = outputRoomState.outputRun;
    if (!originalsCheckCounts && exportProgress?.step !== "originalsCheck") return undefined;
    return <OriginalsCheckedRow originalsCheckCounts={originalsCheckCounts} exportProgress={exportProgress} />;
  }
  const originalsCheckCounts =
    outputRoomState.kind === "current" ? (outputRoomState.writtenOutcome?.originalsCheckCounts ?? null) : null;
  return originalsCheckCounts ? (
    <OriginalsCheckedRow originalsCheckCounts={originalsCheckCounts} exportProgress={null} />
  ) : undefined;
}

/** The list of files as the room's state shows it, with the row “Originale geprüft” and the video settings. */
function OutputFileList(props: {
  outputRoomState: OutputRoomState;
  sessionOutputOverview: SessionOutputOverview;
  exportDefaults: ExportDefaults;
  outputRun: OutputRun | null;
  failureReason: string | null;
  isStarting: boolean;
  onChangeExportDefaults: (patch: Partial<ExportDefaults>) => void;
}) {
  const { outputRoomState, sessionOutputOverview, exportDefaults } = props;
  return (
    <ExportFileList
      exportFileListRows={getExportFileListRows(outputRoomState, sessionOutputOverview.plannedExportFiles)}
      sessionOutputOverview={sessionOutputOverview}
      exportDefaults={exportDefaults}
      isRealtime={exportDefaults.realtime || !sessionOutputOverview.formsEpisodes}
      montagePosition={props.outputRun?.exportProgress?.montagePosition ?? null}
      failureReason={props.failureReason}
      isChoiceDisabled={outputRoomState.kind === "nothingToExport" || props.isStarting}
      onChangeExportDefaults={props.onChangeExportDefaults}
      originalsCheckedRow={getOriginalsCheckedRow(outputRoomState)}
      montageVideoSettings={
        outputRoomState.kind === "nothingToExport" ? undefined : (
          <MontageVideoSettings
            exportDefaults={exportDefaults}
            montageVideoSizeBytes={sessionOutputOverview.montageVideoEstimate.sizeBytes}
            formsEpisodes={sessionOutputOverview.formsEpisodes}
            isAlwaysOpen={sessionOutputOverview.lastExport === null}
            onChangeExportDefaults={props.onChangeExportDefaults}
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
export function OutputRoomContent(props: OutputRoomContentProps) {
  const { sessionView, sessionOutputOverview } = props;
  const sessionId = sessionView.session.id;
  const { exportDefaults, changeExportDefaults, chooseOutputDir } = useExportDefaults();
  const sessionExport = useSessionExport(sessionId);
  const outputFolderCheck = useOutputFolderCheck();
  const { outputRun, sessionOutputOutcome } = sessionExport;
  const outputRoomState = getOutputRoomState(sessionId, sessionOutputOverview, outputRun, sessionOutputOutcome);
  const { citation, citedPlace } = useCitation(sessionView, sessionOutputOverview);
  const actions = useOutputRoomActions({
    sessionId,
    outputRoomState,
    sessionOutputOverview,
    sessionExport,
    outputFolderCheck,
    citation,
    chooseOutputDir,
    onShowOpenWork: props.onShowOpenWork,
  });
  const headingRef = useFocusOnRunChange(outputRoomState);
  const failureReason = useFailureReason(sessionOutputOutcome);
  const isExportBlocked = outputRun !== null || sessionExport.isStarting;
  const exportBlockedReason = useExportBlockedReason(outputRoomState.kind === "running" ? null : outputRun);
  return (
    <>
      <OutputDirBar sessionOutputOverview={sessionOutputOverview} headingId={props.headingId} />
      <OutputFileList
        outputRoomState={outputRoomState}
        sessionOutputOverview={sessionOutputOverview}
        exportDefaults={exportDefaults}
        outputRun={outputRun}
        failureReason={failureReason}
        isStarting={sessionExport.isStarting}
        onChangeExportDefaults={changeExportDefaults}
      />
      <OutputStatusColumn
        outputRoomState={outputRoomState}
        sessionView={sessionView}
        sessionOutputOverview={sessionOutputOverview}
        exportDefaults={exportDefaults}
        isExportBlocked={isExportBlocked}
        exportBlockedReason={exportBlockedReason}
        citation={citation}
        citedPlace={citedPlace}
        openPointCount={props.openPointCount}
        outputFolderCheckRun={outputFolderCheck.outputFolderCheckRun}
        onCancelFolderCheck={outputFolderCheck.cancelOutputFolderCheck}
        actions={actions}
        headingRef={headingRef}
      />
    </>
  );
}
