import { useLayoutEffect, useRef, useState, type Ref, type RefObject } from "react";
import type {
  ProjectExportDefaults,
  ExportFolderCheckRun,
  SessionExportOverview,
  SessionView,
} from "../../../shared/api.ts";
import { useCommandInfo, type Command } from "../../commands/index.ts";
import { Icon, LinkButton, toCSSVars, type IconName } from "../../ui/index.ts";
import type { CitedMoment } from "./citationText.ts";
import { EXPORT_COMMANDS } from "./commands.ts";
import { ExportFolderCheckLink } from "./exportFolder/ExportFolderCheckLink.tsx";
import type { ExportRoomActions } from "./exportRoomActions.ts";
import type { ExportRoomState } from "./exportRoomState.ts";
import { CancelledCard } from "./status/CancelledCard.tsx";
import { DeletedFilesNote } from "./status/DeletedFilesNote.tsx";
import { FailedCard } from "./status/FailedCard.tsx";
import { FinishedCard } from "./status/FinishedCard.tsx";
import { HeldCard } from "./status/HeldCard.tsx";
import { LastExportCard } from "./status/LastExportCard.tsx";
import { NeverExportedCard } from "./status/NeverExportedCard.tsx";
import { NothingToExportCard } from "./status/NothingToExportCard.tsx";
import { OneTimeExportCard } from "./status/OneTimeExportCard.tsx";
import { TimelineOpenWorkNote } from "./status/TimelineOpenWorkNote.tsx";
import { RunningCard } from "./status/RunningCard.tsx";
import { StatusLinks } from "./status/StatusCard.tsx";
import styles from "./ExportStatusColumn.module.css";

/** What the status column needs to know. */
export interface ExportStatusColumnProps {
  exportRoomState: ExportRoomState;
  sessionView: SessionView;
  sessionExportOverview: SessionExportOverview;
  projectExportDefaults: ProjectExportDefaults;
  /** An export runs or is being started, of whichever session: nothing new can start. */
  isExportBlocked: boolean;
  /** Why “Ausgeben” is off while another session is being exported; `undefined`: it is not. */
  exportBlockedReason: string | undefined;
  citation: string;
  citedMoment: CitedMoment | null;
  exportFolderCheckRun: ExportFolderCheckRun | null;
  onCancelFolderCheck: () => void;
  actions: ExportRoomActions;
  /** The heading of the card, which the room focuses when an export starts or ends. */
  headingRef: Ref<HTMLHeadingElement>;
}

/**
 * The right column of the room “Ausgabe”: the one card that says how the export of the session stands, chosen by the
 * room's state, and below it the small links to the folder of the last export (“Im Viewer ansehen”, “Ordner
 * zeigen”) and “Prüfsummen einer Ausgabe prüfen…”, which is always there. The column stays in view while the list of
 * files scrolls; where it is higher than the room, it scrolls along until its end is in view.
 */
export function ExportStatusColumn(props: ExportStatusColumnProps) {
  const columnRef = useRef<HTMLElement>(null);
  const columnHeightPx = useHeightPx(columnRef);
  return (
    <aside
      ref={columnRef}
      className={styles.exportStatusColumn}
      style={toCSSVars({ "column-height": `${columnHeightPx}px` })}
    >
      <StatusCardOfState {...props} />
      <LinksOfState {...props} />
    </aside>
  );
}

/** The card of the room's state. */
function StatusCardOfState(props: ExportStatusColumnProps) {
  const { exportRoomState, sessionExportOverview, actions, headingRef } = props;
  const sessionId = props.sessionView.session.id;
  const timelineOpenWorkNote = <TimelineOpenWorkNote />;
  // For the cards that are about an export into a folder that has not begun.
  const nextExportProps = {
    sessionExportOverview,
    includesVideo: props.projectExportDefaults.video,
    exportBlockedReason: props.exportBlockedReason,
    timelineOpenWorkNote,
    headingRef,
  };
  switch (exportRoomState.roomStateKind) {
    case "nothingToExport":
      return (
        <NothingToExportCard
          sessionId={sessionId}
          exportability={exportRoomState.exportability}
          headingRef={headingRef}
        />
      );
    case "running":
      return <RunningCard exportRun={exportRoomState.exportRun} headingRef={headingRef} />;
    case "stopped":
      return <StoppedCard {...props} sessionExportOutcome={exportRoomState.sessionExportOutcome} />;
    case "oneTime":
      return <OneTimeExportCard {...nextExportProps} oneTimeExportFolder={exportRoomState.oneTimeExportFolder} />;
    case "neverExported":
      return <NeverExportedCard {...nextExportProps} actions={actions} />;
    case "stale":
      return (
        <LastExportCard
          sessionId={sessionId}
          sessionExportOverview={sessionExportOverview}
          lastExport={exportRoomState.lastExport}
          actions={actions}
          isExportBlocked={props.isExportBlocked}
          exportBlockedReason={props.exportBlockedReason}
          timelineOpenWorkNote={timelineOpenWorkNote}
          headingRef={headingRef}
        />
      );
    case "current":
      return (
        <FinishedCard
          lastExport={exportRoomState.lastExport}
          isElsewhere={exportRoomState.isElsewhere}
          formerSessionExportFolder={exportRoomState.writtenOutcome?.formerSessionExportFolder ?? null}
          citation={props.citation}
          citedMoment={props.citedMoment}
          actions={actions}
          headingRef={headingRef}
        />
      );
  }
}

/** The card of an export that stopped: held by the check of the originals, failed, or cancelled. */
function StoppedCard(
  props: ExportStatusColumnProps & {
    sessionExportOutcome: Extract<ExportRoomState, { roomStateKind: "stopped" }>["sessionExportOutcome"];
  },
) {
  const { sessionExportOutcome, projectExportDefaults, exportBlockedReason, actions, headingRef } = props;
  const sharedProps = {
    exportBlockedReason,
    actions,
    headingRef,
    deletedFilesNote: <DeletedFilesNote plannedExportFiles={props.sessionExportOverview.plannedExportFiles} />,
  };
  if (sessionExportOutcome.outcomeKind === "held")
    return (
      <HeldCard
        {...sharedProps}
        heldOutcome={sessionExportOutcome}
        sessionView={props.sessionView}
        projectExportDefaults={projectExportDefaults}
        isExportBlocked={props.isExportBlocked}
      />
    );
  if (sessionExportOutcome.outcomeKind === "failed")
    return (
      <FailedCard
        {...sharedProps}
        failedOutcome={sessionExportOutcome}
        projectExportDefaults={projectExportDefaults}
        isExportBlocked={props.isExportBlocked}
      />
    );
  return <CancelledCard {...sharedProps} cancelledOutcome={sessionExportOutcome} />;
}

/**
 * The links below the card: what can be done with the folder of the last export, by the room's state, and always the
 * check of a folder against its checksum list. It asks for the folder, so it applies whatever stands with this session.
 */
function LinksOfState(props: ExportStatusColumnProps) {
  const { exportRoomState } = props;
  return (
    <StatusLinks>
      {exportRoomState.roomStateKind === "stale" && (
        <>
          {exportRoomState.lastExport.exportFileKindsInFolder.includes("viewer") && (
            <CommandLink command={EXPORT_COMMANDS.openViewer} icon="eye" />
          )}
          <CommandLink command={EXPORT_COMMANDS.showExportFolder} icon="folder" />
        </>
      )}
      <ExportFolderCheckLink exportFolderCheckRun={props.exportFolderCheckRun} onCancel={props.onCancelFolderCheck} />
      {exportRoomState.roomStateKind === "current" && (
        <CommandLink command={EXPORT_COMMANDS.chooseOneTimeExportFolder} />
      )}
    </StatusLinks>
  );
}

/** A small link below the status card that triggers a command, with an icon; greyed out while it does not apply. */
function CommandLink(props: { command: Command; icon?: IconName }) {
  const commandInfo = useCommandInfo(props.command);
  return (
    <LinkButton className={styles.commandLink} disabled={!commandInfo.active} onClick={commandInfo.run}>
      {props.icon && <Icon name={props.icon} />}
      {commandInfo.label}
    </LinkButton>
  );
}

/**
 * How high an element is right now, in CSS pixels: the stylesheet cannot know it for where the column comes to rest.
 */
function useHeightPx(elementRef: RefObject<HTMLElement | null>): number {
  const [heightPx, setHeightPx] = useState(0);
  // Syncs the height with the layout: with the card of another state, a wrapped line and the size of the window.
  useLayoutEffect(() => {
    const element = elementRef.current!;
    const measure = () => setHeightPx(element.offsetHeight);
    measure();
    const resizeObserver = new ResizeObserver(measure);
    resizeObserver.observe(element);
    return () => resizeObserver.disconnect();
  }, [elementRef]);
  return heightPx;
}
