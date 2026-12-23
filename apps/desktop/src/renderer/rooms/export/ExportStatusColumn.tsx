import { Trans } from "@lingui/react/macro";
import type { ReactNode, Ref } from "react";
import type {
  ProjectExportDefaults,
  ExportFolderCheckRun,
  SessionExportOverview,
  SessionView,
} from "../../../shared/api.ts";
import { useCommandInfo, type Command } from "../../commands/index.ts";
import { Icon, LinkButton, type IconName } from "../../ui/index.ts";
import type { CitedMoment } from "./citationText.ts";
import { EXPORT_COMMANDS } from "./commands.ts";
import { ExportFolderCheckLink } from "./ExportFolderCheckLink.tsx";
import type { ExportRoomActions } from "./exportRoomActions.ts";
import type { ExportRoomState } from "./exportRoomState.ts";
import { CancelledCard } from "./status/CancelledCard.tsx";
import { FailedCard } from "./status/FailedCard.tsx";
import { FinishedCard } from "./status/FinishedCard.tsx";
import { HeldCard } from "./status/HeldCard.tsx";
import { LastExportCard } from "./status/LastExportCard.tsx";
import { NeverExportedCard } from "./status/NeverExportedCard.tsx";
import { NothingToExportCard } from "./status/NothingToExportCard.tsx";
import { OpenPointsNote } from "./status/OpenPointsNote.tsx";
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
  openPointCount: number;
  exportFolderCheckRun: ExportFolderCheckRun | null;
  onCancelFolderCheck: () => void;
  actions: ExportRoomActions;
  /** The heading of the card, which the room focuses when an export starts or ends. */
  headingRef: Ref<HTMLHeadingElement>;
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

/** The card of an export that stopped: held by the check of the originals, failed, or cancelled. */
function StoppedCard(
  props: ExportStatusColumnProps & {
    sessionExportOutcome: Extract<ExportRoomState, { kind: "stopped" }>["sessionExportOutcome"];
  },
) {
  const { sessionExportOutcome, actions, headingRef } = props;
  if (sessionExportOutcome.kind === "held")
    return (
      <HeldCard
        heldOutcome={sessionExportOutcome}
        sessionView={props.sessionView}
        isExportBlocked={props.isExportBlocked}
        exportBlockedReason={props.exportBlockedReason}
        actions={actions}
        headingRef={headingRef}
      />
    );
  if (sessionExportOutcome.kind === "failed")
    return (
      <FailedCard
        failedOutcome={sessionExportOutcome}
        projectExportDefaults={props.projectExportDefaults}
        isExportBlocked={props.isExportBlocked}
        exportBlockedReason={props.exportBlockedReason}
        actions={actions}
        headingRef={headingRef}
      />
    );
  return (
    <CancelledCard
      cancelledOutcome={sessionExportOutcome}
      exportBlockedReason={props.exportBlockedReason}
      actions={actions}
      headingRef={headingRef}
    />
  );
}

/** The card of the room's state. */
function StatusCardOfState(props: ExportStatusColumnProps) {
  const { exportRoomState, sessionExportOverview, actions, headingRef } = props;
  const sessionId = props.sessionView.session.id;
  const openPointsNote = <OpenPointsNote openPointCount={props.openPointCount} onShowOpenWork={actions.showOpenWork} />;
  switch (exportRoomState.kind) {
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
    case "neverExported":
      return (
        <NeverExportedCard
          sessionExportOverview={sessionExportOverview}
          includesVideo={props.projectExportDefaults.video}
          exportBlockedReason={props.exportBlockedReason}
          openPointsNote={openPointsNote}
          headingRef={headingRef}
        />
      );
    case "stale":
      return (
        <LastExportCard
          sessionId={sessionId}
          sessionExportOverview={sessionExportOverview}
          lastExport={exportRoomState.lastExport}
          actions={actions}
          isExportBlocked={props.isExportBlocked}
          exportBlockedReason={props.exportBlockedReason}
          openPointsNote={openPointsNote}
          headingRef={headingRef}
        />
      );
    case "current":
      return (
        <FinishedCard
          lastExport={exportRoomState.lastExport}
          formerSessionExportDir={exportRoomState.writtenOutcome?.formerSessionExportDir ?? null}
          citation={props.citation}
          citedMoment={props.citedMoment}
          actions={actions}
          headingRef={headingRef}
        />
      );
  }
}

/** The links below the card: what can be done with the folder of the last export, by the room's state. */
function LinksOfState(props: ExportStatusColumnProps) {
  const { exportRoomState, exportFolderCheckRun } = props;
  const folderCheckLink = (wording: ReactNode) => (
    <ExportFolderCheckLink exportFolderCheckRun={exportFolderCheckRun} onCancel={props.onCancelFolderCheck}>
      {wording}
    </ExportFolderCheckLink>
  );
  if (exportRoomState.kind === "stale") {
    const kindsInFolder = new Set(exportRoomState.lastExport.fileKindsInFolder);
    return (
      <StatusLinks>
        {kindsInFolder.has("viewer") && <CommandLink command={EXPORT_COMMANDS.openViewer} icon="eye" />}
        <CommandLink command={EXPORT_COMMANDS.showExportDir} icon="folder" />
        {(kindsInFolder.has("checksumList") || exportFolderCheckRun) &&
          folderCheckLink(
            <Trans comment="Room “Ausgabe”: link below the card that checks a folder against its checksum list">
              Prüfsummen prüfen…
            </Trans>,
          )}
      </StatusLinks>
    );
  }
  if (exportRoomState.kind === "current")
    return (
      <StatusLinks>
        {folderCheckLink(
          <Trans comment="Room “Ausgabe”: link below the card “Der Ordner steht.” that checks the folder against its checksum list">
            Prüfsummen der Ausgabe prüfen…
          </Trans>,
        )}
        <CommandLink command={EXPORT_COMMANDS.exportIntoOtherDir} />
      </StatusLinks>
    );
  // A check that still runs shows in every state, so it can be followed and cancelled.
  return exportFolderCheckRun ? <StatusLinks>{folderCheckLink(null)}</StatusLinks> : null;
}

/**
 * The right column of the room “Ausgabe”: the one card that says how the export of the session stands, chosen by the
 * room's state, and below it the small links to the folder of the last export (“Im Viewer ansehen”, “Ordner
 * zeigen”, “Prüfsummen prüfen…”). The column stays in view while the list of files scrolls.
 */
export function ExportStatusColumn(props: ExportStatusColumnProps) {
  return (
    <aside className={styles.exportStatusColumn}>
      <StatusCardOfState {...props} />
      <LinksOfState {...props} />
    </aside>
  );
}
