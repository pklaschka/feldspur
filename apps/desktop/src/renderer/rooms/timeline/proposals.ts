/**
 * Suggestions from the audio analysis as the table of clocks reads them: which one counts for a device, and whether
 * the audio tracks matched clearly enough to accept it without listening first; and whether a device's audio tracks
 * were compared without any suggestion coming out of it.
 */
import type { DeviceView, ProposalView, SessionView, SourceView } from "../../../shared/api.ts";
import { findDeviceProposal } from "../../platform/index.ts";

/**
 * The highest confidence a weak match can get: the analysis puts a match it calls certain into 0.5 … 1 and every
 * other into 0 … 0.5 (`packages/media/src/analyze.ts`). Both ends meet at 0.5, and a weak clap with the loudest claps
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

/** Kinds of files that carry an audio track the audio analysis compares. */
const AUDIO_TRACK_KINDS: ReadonlySet<SourceView["kind"]> = new Set(["audio", "video"]);

/**
 * Was every audio track of the device compared without a suggestion coming out of it? Only then the row may say “kein
 * Vorschlag”: before the search, or while some of its recordings wait for it, nothing is known yet.
 */
export function hasFruitlessAnalysis(device: DeviceView, sessionView: SessionView): boolean {
  const audioTrackSources = sessionView.sources.filter(
    (source) => source.deviceId === device.id && AUDIO_TRACK_KINDS.has(source.kind),
  );
  return audioTrackSources.length > 0 && audioTrackSources.every((source) => source.hasAudioAnalysis);
}
