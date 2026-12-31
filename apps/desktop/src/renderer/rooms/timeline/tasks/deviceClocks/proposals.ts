/**
 * Suggestions from the audio analysis as the table of clocks reads them: which one counts for a device, and whether
 * the audio tracks matched clearly enough to accept it without listening first; and whether a device's audio tracks
 * were compared without any suggestion coming out of it; and which device the table and the axis set off.
 */
import type { DeviceView, ProposalView, SessionView } from "../../../../../shared/api/index.ts";
import { findDeviceProposal } from "../../../../platform/index.ts";
import { isRecording } from "../../../../files/index.ts";

/**
 * The highest confidence a weak match can get: the analysis puts a match it calls certain into 0.5 … 1 and every
 * other into 0 … 0.5 (`packages/media/src/analysis/analyze.ts`). Both ends meet at 0.5, and a weak clap with the loudest claps
 * lands there, while a certain match ends up above it (comparing audio tracks counts as certain only from a score of
 * 0.25 on, which gives at least 0.63). So 0.5 itself still counts as weak.
 */
const HIGHEST_WEAK_CONFIDENCE = 0.5;

/** Did the audio tracks match clearly? A weak match is to be listened to before it is accepted. */
export function isClearProposal(proposal: Pick<ProposalView, "confidence">): boolean {
  return (proposal.confidence ?? 0) > HIGHEST_WEAK_CONFIDENCE;
}

/**
 * The suggestions that “Alle eindeutigen übernehmen” accepts: for every device whose clock still waits
 * for a sync the one that counts, where the audio tracks matched clearly.
 */
export function findClearProposals(sessionView: Pick<SessionView, "devices" | "proposals">): ProposalView[] {
  return sessionView.devices.flatMap((device) => {
    if (device.isReference || device.offsetMs !== null) return [];
    const proposal = findDeviceProposal(device, sessionView);
    return proposal && isClearProposal(proposal) ? [proposal] : [];
  });
}

/**
 * Was every audio track of the device compared without a suggestion coming out of it? Only then the row may say “kein
 * Vorschlag”: before the search, or while some of its recordings wait for it, nothing is known yet.
 */
export function hasFruitlessAnalysis(device: DeviceView, sessionView: SessionView): boolean {
  const audioTrackSources = sessionView.sources.filter(
    // Recordings carry the audio tracks the audio analysis compares.
    (source) => source.deviceId === device.id && isRecording(source),
  );
  return audioTrackSources.length > 0 && audioTrackSources.every((source) => source.hasAudioAnalysis);
}

/**
 * The first device a suggestion waits for: one whose clock has no offset goes before one that only has an estimate
 * (typed, or from an announced time), which the suggestion would replace.
 *
 * @param devices The devices in the order of the table's rows.
 */
export function findDeviceWithWaitingProposal(
  devices: readonly DeviceView[],
  sessionView: Pick<SessionView, "proposals">,
): DeviceView | null {
  const waitingDevices = devices.filter((device) => findDeviceProposal(device, sessionView) !== null);
  return waitingDevices.find((device) => device.offsetMs === null) ?? waitingDevices[0] ?? null;
}

/**
 * The device to look at now in the table of clocks: the first whose clock was synced a moment ago, as long as it is
 * still synced (not after undo), else one whose suggestion waits for a decision (the first without an offset, before
 * those with an estimated one), else the first for which the search found nothing and an anchor is the way on. The
 * reference clock comes first, as in the table, the others keep their order.
 *
 * @param justSyncedDeviceIds The devices whose clocks were synced in this room a moment ago.
 * @returns `null` when no device is to be looked at in particular.
 */
export function findCurrentDeviceId(sessionView: SessionView, justSyncedDeviceIds: readonly string[]): string | null {
  const devices = [...sessionView.devices].sort((a, b) => Number(b.isReference) - Number(a.isReference));
  const isStillSynced = (device: DeviceView) => justSyncedDeviceIds.includes(device.id) && device.offsetMs !== null;
  const justSyncedDevice = devices.find(isStillSynced);
  if (justSyncedDevice) return justSyncedDevice.id;
  const waitingDevice = findDeviceWithWaitingProposal(devices, sessionView);
  if (waitingDevice) return waitingDevice.id;
  const isLeftWithoutProposal = (device: DeviceView) =>
    !device.isReference && device.offsetMs === null && hasFruitlessAnalysis(device, sessionView);
  return devices.find(isLeftWithoutProposal)?.id ?? null;
}
