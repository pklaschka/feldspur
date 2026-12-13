/**
 * How a device's clock stands, as every part of the UI says it: the room “Material” in the head of a device, the room
 * “Zeitachse” in the head of its track and in the table of clocks. It is read off the project's state (the session's
 * view), so it lives here and not in one of the rooms, which do not know each other. The words are written where
 * they are shown.
 */
import { toMilliseconds } from "@feldspur/core/time";
import type { DeviceRow, ProposalRow, SessionView } from "../../shared/api.ts";

/**
 * What a device's head says about its clock. This list is the source of `DeviceClockStateKind`; the words
 * are written where the state is shown.
 */
const DEVICE_CLOCK_STATES = {
  /** The session's reference clock: all others are measured against it. */
  reference: true,
  /** The offset from the reference clock is known. */
  synced: true,
  /** Not synced yet, but the audio analysis suggests an offset. */
  proposed: true,
  /** Has a clock of its own and no offset yet. */
  unsynced: true,
  /** Needs no sync: a diary, notes, or only context. */
  none: true,
} as const satisfies Record<string, true>;

/** How a device's clock stands: a key of `DEVICE_CLOCK_STATES`. */
type DeviceClockStateKind = keyof typeof DEVICE_CLOCK_STATES;

/** A device's clock as the UI shows it. */
export interface DeviceClockState {
  kind: DeviceClockStateKind;
  /**
   * Offset in ms, positive = runs ahead: the known one (“synced”) or the suggested one (“proposed”). Both include the
   * whole days by which the clock's date was corrected (`DeviceRow.dateShiftDays`), so this is how far what the clock
   * showed lies from the reference clock.
   */
  offsetMs: number | null;
  /** How many anchors tie the device's recordings to others (“synced” only). */
  anchors: number;
}

/**
 * How a device's clock stands.
 *
 * @param view The session; it knows which devices need a sync, the anchors and the open suggestions.
 */
export function getDeviceClockState(device: DeviceRow, view: SessionView): DeviceClockState {
  const noOffset = { offsetMs: null, anchors: 0 };
  if (device.isReference) return { kind: "reference", ...noOffset };
  if (!view.devices.some((d) => d.id === device.id)) return { kind: "none", ...noOffset };
  // A clock that stood on a wrong day is off by those days too. The correction is what is added to what the clock
  // shows, hence the minus; the stored offset and a suggestion are both measured after the correction.
  const dateShiftDurationMs = toMilliseconds({ hours: 24 * device.dateShiftDays });
  if (device.offsetMs !== null) {
    const ownSourceIds = new Set(view.rows.filter((row) => row.deviceId === device.id).map((row) => row.id));
    const anchors = view.anchors.filter((a) => ownSourceIds.has(a.a.sourceId) || ownSourceIds.has(a.b.sourceId)).length;
    return { kind: "synced", offsetMs: device.offsetMs - dateShiftDurationMs, anchors };
  }
  const proposal = findDeviceProposal(device, view);
  if (proposal?.impliedOffsetMs != null) {
    return { kind: "proposed", offsetMs: proposal.impliedOffsetMs - dateShiftDurationMs, anchors: 0 };
  }
  return { kind: "unsynced", ...noOffset };
}

/**
 * The suggestion from the audio analysis that counts for a device: of those that say how far its clock is off, the
 * most confident, on a tie the first, as accepting several at once picks it too (`main/edits.pickBestPerDevice`).
 *
 * @returns `null` when no such suggestion waits for the device.
 */
export function findDeviceProposal(device: DeviceRow, view: Pick<SessionView, "proposals">): ProposalRow | null {
  const proposals = view.proposals.filter((p) => p.deviceId === device.id && p.impliedOffsetMs !== null);
  return proposals.reduce<ProposalRow | null>(
    (best, proposal) => (best && (best.confidence ?? 0) >= (proposal.confidence ?? 0) ? best : proposal),
    null,
  );
}
