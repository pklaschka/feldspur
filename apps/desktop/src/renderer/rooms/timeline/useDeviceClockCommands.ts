import type { DeviceView, ProposalView, SessionView } from "../../../shared/api.ts";
import { useCommand } from "../../commands/index.ts";
import { findDeviceProposal } from "../../platform/index.ts";
import { TIMELINE_COMMANDS } from "./commands.ts";
import { timeline } from "./store.ts";

/**
 * The keys of the task “Uhren” while the table of clocks shows: Enter accepts the suggestion of the first row whose
 * suggestion waits, `H` lets its two recordings sound together, and `A` opens “Anker setzen” for the first device
 * whose clock is not synced (one without a suggestion before one with). The rows count from the top, the reference
 * clock first, as the table shows them. A command applies only while there is such a row.
 *
 * @param devices The devices in the order of the table's rows.
 * @param onAcceptProposal Accepts the suggestion as its device's anchor, like the row's “Übernehmen”, but leaves the
 *   focus where it is: the next Enter shall reach the next row, not a button.
 */
export function useDeviceClockCommands(
  devices: readonly DeviceView[],
  sessionView: SessionView,
  onAcceptProposal: (deviceId: string, proposal: ProposalView) => void,
): void {
  const unsyncedDevicesWithProposal = devices
    .filter((device) => !device.isReference && device.offsetMs === null)
    .map((device) => ({ device, proposal: findDeviceProposal(device, sessionView) }));
  const deviceToAccept = unsyncedDevicesWithProposal.find(({ proposal }) => proposal !== null)?.device;
  const firstWaitingProposal = deviceToAccept ? findDeviceProposal(deviceToAccept, sessionView) : null;
  const deviceToAnchor = (
    unsyncedDevicesWithProposal.find(({ proposal }) => proposal === null) ?? unsyncedDevicesWithProposal[0]
  )?.device;
  useCommand(
    TIMELINE_COMMANDS.acceptProposal,
    () => deviceToAccept && firstWaitingProposal && onAcceptProposal(deviceToAccept.id, firstWaitingProposal),
    firstWaitingProposal !== null,
  );
  useCommand(
    TIMELINE_COMMANDS.checkProposal,
    () => firstWaitingProposal && startProposalCheck(firstWaitingProposal.anchorId),
    firstWaitingProposal !== null,
  );
  useCommand(
    TIMELINE_COMMANDS.setAnchor,
    () => deviceToAnchor && startAnchorFlow(deviceToAnchor.id),
    deviceToAnchor !== undefined,
  );
}

/** Opens the pane that lets the two recordings of a suggestion sound together. */
function startProposalCheck(anchorId: string): void {
  timeline.send({ type: "startFlow", flow: { kind: "proposalCheck", anchorId } });
}

/** Opens “Anker setzen” for a device. */
function startAnchorFlow(deviceId: string): void {
  timeline.send({ type: "startFlow", flow: { kind: "anchor", deviceId } });
}
