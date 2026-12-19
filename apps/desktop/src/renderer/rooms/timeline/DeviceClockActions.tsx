import { Trans } from "@lingui/react/macro";
import type { DeviceClockState, DeviceView, ProposalView, SessionView } from "../../../shared/api.ts";
import type { Platform } from "../../platform/index.ts";
import { Button } from "../../ui/index.ts";
import { findAnchorRefinement } from "./anchorRefinement.ts";
import { findDeviceAnchor } from "./anchors.ts";
import { DeviceClockMenu } from "./DeviceClockMenu.tsx";
import { hasFruitlessAnalysis, isClearProposal } from "./proposals.ts";
import { timeline } from "./store.ts";
import styles from "./DeviceClockActions.module.css";

/** Properties of `DeviceClockActions`. */
export interface DeviceClockActionsProps {
  device: DeviceView;
  sessionView: SessionView;
  deviceClockState: DeviceClockState;
  /** The suggestion that counts for the device; `null`: none waits. */
  proposal: ProposalView | null;
  /** Makes a change to the device's clock; the caller reports what fails. */
  onChange: (call: (platform: Platform) => Promise<SessionView>) => void;
  /** Accepts the suggestion as the device's anchor. */
  onAcceptProposal: (proposal: ProposalView) => void;
  /** Turns the row into the fields for typing the offset. */
  onEditOffset: () => void;
}

/**
 * What can be done about a device's clock, at the end of its row in the table of clocks: “Übernehmen” and “Anhören”
 * where a suggestion waits (`ProposalButtons`), “Anker setzen” and “Uhr stimmt” for a clock without a sync and
 * without a suggestion, and the menu “⋯”. Once a search found nothing for the device, “Anker setzen” is the row's
 * main button and stands alone. The reference clock has no actions. In a narrow task panel only the main button stays
 * beside “⋯” (the others carry `data-secondary`); the menu offers every one of them.
 */
export function DeviceClockActions(props: DeviceClockActionsProps) {
  const { device, sessionView, deviceClockState, proposal, onChange, onAcceptProposal, onEditOffset } = props;
  // After a search that found nothing for the device, the anchor is the way on: its button is the row's main one.
  const isAnchorNext = deviceClockState.kind === "unsynced" && hasFruitlessAnalysis(device, sessionView);
  if (deviceClockState.kind === "reference") return null;
  const anchor = findDeviceAnchor(sessionView, device.id);
  return (
    <span className={styles.deviceClockActions}>
      {deviceClockState.kind === "proposed" && proposal && (
        <ProposalButtons proposal={proposal} onAccept={() => onAcceptProposal(proposal)} />
      )}
      {deviceClockState.kind === "unsynced" && (
        <Button
          size="sm"
          icon="anchor"
          variant={isAnchorNext ? "primary" : "default"}
          onClick={() => timeline.send({ type: "startFlow", flow: { kind: "anchor", deviceId: device.id } })}
        >
          <Trans comment="Button in the table of clocks: opens the flow that sets an anchor for this device by hand">
            Anker setzen
          </Trans>
        </Button>
      )}
      {deviceClockState.kind === "unsynced" && !isAnchorNext && (
        <Button
          size="sm"
          data-secondary
          tooltip={
            <Trans comment="Tooltip of “Uhr stimmt” in the table of clocks">
              Die Uhr dieses Geräts ging richtig. Seine Dateien gelten dann als sicher.
            </Trans>
          }
          onClick={() => onChange((platform) => platform.setDeviceOffset(device.id, 0))}
        >
          <Trans comment="Button in the table of clocks: this device's clock showed the right time, no offset">
            Uhr stimmt
          </Trans>
        </Button>
      )}
      <DeviceClockMenu
        device={device}
        deviceClockState={deviceClockState}
        proposal={deviceClockState.kind === "proposed" ? proposal : null}
        anchor={anchor}
        referenceRecordingLabel={
          (anchor && findAnchorRefinement(anchor, sessionView, null)?.referencePoint.source.label) ?? null
        }
        onChange={onChange}
        onAcceptProposal={onAcceptProposal}
        onEditOffset={onEditOffset}
      />
    </span>
  );
}

/**
 * The two buttons of a row whose suggestion waits: “Übernehmen” and “Anhören”. The row's main button comes first:
 * “Übernehmen” when the audio tracks matched clearly, “Anhören” when the match is weak and asks for the ear.
 */
function ProposalButtons({ proposal, onAccept }: { proposal: ProposalView; onAccept: () => void }) {
  const isClear = isClearProposal(proposal);
  const { referenceLabel: referenceRecordingLabel } = proposal;
  const acceptButton = (
    <Button
      key="accept"
      size="sm"
      variant={isClear ? "primary" : "default"}
      data-secondary={!isClear || undefined}
      onClick={onAccept}
    >
      <Trans
        context="suggestion"
        comment="Button in the table of clocks: accepts the suggested offset of this device's clock as an anchor"
      >
        Übernehmen
      </Trans>
    </Button>
  );
  const listenButton = (
    <Button
      key="listen"
      size="sm"
      icon="headphones"
      variant={isClear ? "default" : "primary"}
      data-secondary={isClear || undefined}
      tooltip={
        <Trans comment="Tooltip of “Anhören” in the table of clocks; {referenceRecordingLabel}: short name of the recording the clock is measured against, such as A-01">
          Mit {referenceRecordingLabel} zusammen anhören
        </Trans>
      }
      onClick={() => timeline.send({ type: "startFlow", flow: { kind: "proposalCheck", anchorId: proposal.anchorId } })}
    >
      <Trans comment="Button in the table of clocks: lets the suggestion's two recordings sound together, to check it by ear">
        Anhören
      </Trans>
    </Button>
  );
  return isClear ? [acceptButton, listenButton] : [listenButton, acceptButton];
}
