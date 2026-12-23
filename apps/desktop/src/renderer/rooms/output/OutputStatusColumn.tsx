import { Trans } from "@lingui/react/macro";
import type { ReactNode, Ref } from "react";
import type { ExportDefaults, OutputFolderCheckRun, SessionOutputOverview, SessionView } from "../../../shared/api.ts";
import { useCommandInfo, type Command } from "../../commands/index.ts";
import { Icon, LinkButton, type IconName } from "../../ui/index.ts";
import type { CitedPlace } from "./citationText.ts";
import { OUTPUT_COMMANDS } from "./commands.ts";
import { OutputFolderCheckLink } from "./OutputFolderCheckLink.tsx";
import type { OutputRoomActions } from "./outputRoomActions.ts";
import type { OutputRoomState } from "./outputState.ts";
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
import styles from "./OutputStatusColumn.module.css";

/** What the status column needs to know. */
export interface OutputStatusColumnProps {
  outputRoomState: OutputRoomState;
  sessionView: SessionView;
  sessionOutputOverview: SessionOutputOverview;
  exportDefaults: ExportDefaults;
  /** An export runs or is being started, of whichever session: nothing new can start. */
  isExportBlocked: boolean;
  /** Why “Ausgeben” is off while another session is being exported; `undefined`: it is not. */
  exportBlockedReason: string | undefined;
  citation: string;
  citedPlace: CitedPlace | null;
  openPointCount: number;
  outputFolderCheckRun: OutputFolderCheckRun | null;
  onCancelFolderCheck: () => void;
  actions: OutputRoomActions;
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
  props: OutputStatusColumnProps & {
    sessionOutputOutcome: Extract<OutputRoomState, { kind: "stopped" }>["sessionOutputOutcome"];
  },
) {
  const { sessionOutputOutcome, actions, headingRef } = props;
  if (sessionOutputOutcome.kind === "held")
    return (
      <HeldCard
        heldOutcome={sessionOutputOutcome}
        sessionView={props.sessionView}
        isExportBlocked={props.isExportBlocked}
        exportBlockedReason={props.exportBlockedReason}
        actions={actions}
        headingRef={headingRef}
      />
    );
  if (sessionOutputOutcome.kind === "failed")
    return (
      <FailedCard
        failedOutcome={sessionOutputOutcome}
        exportDefaults={props.exportDefaults}
        isExportBlocked={props.isExportBlocked}
        exportBlockedReason={props.exportBlockedReason}
        actions={actions}
        headingRef={headingRef}
      />
    );
  return (
    <CancelledCard
      cancelledOutcome={sessionOutputOutcome}
      exportBlockedReason={props.exportBlockedReason}
      actions={actions}
      headingRef={headingRef}
    />
  );
}

/** The card of the room's state. */
function StatusCardOfState(props: OutputStatusColumnProps) {
  const { outputRoomState, sessionOutputOverview, actions, headingRef } = props;
  const sessionId = props.sessionView.session.id;
  const openPointsNote = <OpenPointsNote openPointCount={props.openPointCount} onShowOpenWork={actions.showOpenWork} />;
  switch (outputRoomState.kind) {
    case "nothingToExport":
      return (
        <NothingToExportCard
          sessionId={sessionId}
          exportability={outputRoomState.exportability}
          headingRef={headingRef}
        />
      );
    case "running":
      return <RunningCard outputRun={outputRoomState.outputRun} headingRef={headingRef} />;
    case "stopped":
      return <StoppedCard {...props} sessionOutputOutcome={outputRoomState.sessionOutputOutcome} />;
    case "neverExported":
      return (
        <NeverExportedCard
          sessionOutputOverview={sessionOutputOverview}
          includesVideo={props.exportDefaults.video}
          exportBlockedReason={props.exportBlockedReason}
          openPointsNote={openPointsNote}
          headingRef={headingRef}
        />
      );
    case "stale":
      return (
        <LastExportCard
          sessionId={sessionId}
          sessionOutputOverview={sessionOutputOverview}
          lastExport={outputRoomState.lastExport}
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
          lastExport={outputRoomState.lastExport}
          citation={props.citation}
          citedPlace={props.citedPlace}
          actions={actions}
          headingRef={headingRef}
        />
      );
  }
}

/** The links below the card: what can be done with the folder of the last export, by the room's state. */
function LinksOfState(props: OutputStatusColumnProps) {
  const { outputRoomState, outputFolderCheckRun } = props;
  const folderCheckLink = (wording: ReactNode) => (
    <OutputFolderCheckLink outputFolderCheckRun={outputFolderCheckRun} onCancel={props.onCancelFolderCheck}>
      {wording}
    </OutputFolderCheckLink>
  );
  if (outputRoomState.kind === "stale") {
    const kindsInFolder = new Set(outputRoomState.lastExport.fileKindsInFolder);
    return (
      <StatusLinks>
        {kindsInFolder.has("viewer") && <CommandLink command={OUTPUT_COMMANDS.openViewer} icon="eye" />}
        <CommandLink command={OUTPUT_COMMANDS.showOutputDir} icon="folder" />
        {(kindsInFolder.has("checksumList") || outputFolderCheckRun) &&
          folderCheckLink(
            <Trans comment="Room “Ausgabe”: link below the card that checks a folder against its checksum list">
              Prüfsummen prüfen…
            </Trans>,
          )}
      </StatusLinks>
    );
  }
  if (outputRoomState.kind === "current")
    return (
      <StatusLinks>
        {folderCheckLink(
          <Trans comment="Room “Ausgabe”: link below the card “Der Ordner steht.” that checks the folder against its checksum list">
            Prüfsummen der Ausgabe prüfen…
          </Trans>,
        )}
        <CommandLink command={OUTPUT_COMMANDS.exportIntoOtherDir} />
      </StatusLinks>
    );
  // A check that still runs shows in every state, so it can be followed and cancelled.
  return outputFolderCheckRun ? <StatusLinks>{folderCheckLink(null)}</StatusLinks> : null;
}

/**
 * The right column of the room “Ausgabe”: the one card that says how the export of the session stands, chosen by the
 * room's state, and below it the small links to the folder of the last export (“Im Viewer ansehen”, “Ordner
 * zeigen”, “Prüfsummen prüfen…”). The column stays in view while the list of files scrolls.
 */
export function OutputStatusColumn(props: OutputStatusColumnProps) {
  return (
    <aside className={styles.outputStatusColumn}>
      <StatusCardOfState {...props} />
      <LinksOfState {...props} />
    </aside>
  );
}
