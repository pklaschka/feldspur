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
 * @param onAcceptProposal Accepts the suggestion as the device's anchor, like the row's “Übernehmen”, but leaves the
 *   focus where it is: the next Enter shall reach the next row, not a button.
 */
export function useDeviceClockCommands(
  devices: readonly DeviceView[],
  sessionView: SessionView,
  onAcceptProposal: (deviceId: string, proposal: ProposalView) => void,
): void {
  const unsyncedDevices = devices.filter((device) => !device.isReference && device.offsetMs === null);
  const waiting = unsyncedDevices
    .map((device) => ({ deviceId: device.id, proposal: findDeviceProposal(device, sessionView) }))
    .find(({ proposal }) => proposal !== null);
  const waitingProposal = waiting?.proposal ?? null;
  const deviceToAnchor =
    unsyncedDevices.find((device) => findDeviceProposal(device, sessionView) === null) ?? unsyncedDevices[0];
  useCommand(
    TIMELINE_COMMANDS.acceptProposal,
    () => waiting && waitingProposal && onAcceptProposal(waiting.deviceId, waitingProposal),
    waitingProposal !== null,
  );
  useCommand(
    TIMELINE_COMMANDS.checkProposal,
    () =>
      waitingProposal &&
      timeline.send({ type: "startFlow", flow: { kind: "proposalCheck", anchorId: waitingProposal.anchorId } }),
    waitingProposal !== null,
  );
  useCommand(
    TIMELINE_COMMANDS.setAnchor,
    () => deviceToAnchor && timeline.send({ type: "startFlow", flow: { kind: "anchor", deviceId: deviceToAnchor.id } }),
    deviceToAnchor !== undefined,
  );
}
