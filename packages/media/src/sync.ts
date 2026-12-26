/**
 * Propose anchors: for recordings whose clock is not yet aligned, find the
 * moment that sounds the same in a reliably placed recording.
 *
 * Two ways that complement each other:
 * 1. Audio comparison: overlapping recordings of the same event (your
 *    voice in audio and video) via cross-correlation of the envelopes.
 * 2. Sync signals: sharp sounds (clapping) in both recordings. A
 *    single clap is ambiguous; therefore all clips of a device
 *    vote together on which clock offset fits all of them best.
 *
 * The result is only proposals. They are taken over only after confirmation.
 *
 * Context: “Abgleichen” (align) step. `analyzeSession` (`packages/media/src/analyze.ts`) calls `proposeAnchors` after
 * the audio analysis and stores the proposals as proposed anchors (`SyncAnchor` with `proposed`) in the project.
 * Computation happens only on the envelopes (`Envelope` from `packages/media/src/audio.ts`), no file is read.
 */
import {
  getEffectivePlainDateTimeMs,
  type Device,
  type Id,
  type ResolveResult,
  type Source,
  type TimeEvidence,
} from "@feldspur/core";
import { detectTransients, estimateOffset, type Envelope, type Transient } from "./audio.ts";
import { toMilliseconds, type PlainDateTimeMs } from "@feldspur/core/time";

/** Proposal for an anchor: position `refAtMediaMs` in one recording is the same moment as `atMediaMs` in the other. */
export interface AnchorProposal {
  /** Recording placed reliably (reference side). */
  refSourceId: Id;
  /** Position in the reference recording, in ms from the start of the file. */
  refAtMediaMs: number;
  /** Recording being aligned. */
  sourceId: Id;
  /** Position in this recording, in ms from the start of the file. */
  atMediaMs: number;
  method: "clap" | "audio-correlation";
  /** How many claps or how unambiguous the correlation is. */
  votes: number;
  /** Strength of the proposal, 0 to 1 (quality of the correlation or sharpness of the two claps). */
  score: number;
  confidence: "high" | "low";
  /** Resulting clock offset of the device (if it has a device clock); positive means: the clock is fast. */
  impliedDeviceOffsetMs: number | null;
}

/** State of the session (like `ResolveInput` from `packages/core/src/resolve.ts`), its timeline and the envelopes. */
export interface ProposeInput {
  sources: Source[];
  devices: Device[];
  evidence: TimeEvidence[];
  session: { timeZone: string };
  /** The current position of all sources; from it follows which recordings count as reliably placed. */
  resolvedTimeline: ResolveResult;
  /** Envelope per source from the audio analysis; recordings without an envelope are left out. */
  envelopes: Map<Id, Envelope>;
}

export interface ProposeOptions {
  /** Tolerance within which two claps count as the “same offset”. */
  toleranceMs?: number;
  /** A device clock may be off by at most this much. */
  maxOffsetMs?: number;
  /** Search window of the correlation around the expected position. */
  searchDurationMs?: number;
}

/**
 * Proposals for all audio and video recordings not yet reliably placed. Empty if there is no reliably
 * placed recording the others could be aligned to.
 */
export function proposeAnchors(input: ProposeInput, options: ProposeOptions = {}): AnchorProposal[] {
  const tol = options.toleranceMs ?? 150;
  // Clocks can be far off (time zone forgotten, date never set); small offsets still win.
  const maxOffset = options.maxOffsetMs ?? toMilliseconds({ days: 400 });
  const searchDurationMs = options.searchDurationMs ?? toMilliseconds({ minutes: 10 });
  const { resolvedTimeline } = input;

  // Reliably placed: position by hand or via an anchor, or a device with a known clock offset.
  const trustedIds = new Set<Id>();
  for (const listedSource of input.sources) {
    const placement = resolvedTimeline.placements.get(listedSource.id);
    if (!placement || !isAv(listedSource) || !input.envelopes.has(listedSource.id)) continue;
    const clock = listedSource.deviceId ? resolvedTimeline.deviceClocks.get(listedSource.deviceId) : undefined;
    if (placement.basis.kind === "manual" || placement.basis.kind === "anchor" || clock?.offsetMs != null)
      trustedIds.add(listedSource.id);
  }
  const trusted = input.sources.filter((source) => trustedIds.has(source.id));
  const pending = input.sources.filter(
    (source) => isAv(source) && !trustedIds.has(source.id) && input.envelopes.has(source.id),
  );
  if (!trusted.length || !pending.length) return [];

  // Sync signals of the reference side in real time.
  const refEvents: { sourceId: Id; clap: Transient; referencePlainDateTimeMs: PlainDateTimeMs }[] = [];
  for (const trustedSource of trusted) {
    const start = resolvedTimeline.placements.get(trustedSource.id)!.startPlainDateTimeMs;
    for (const clap of detectTransients(input.envelopes.get(trustedSource.id)!))
      refEvents.push({ sourceId: trustedSource.id, clap, referencePlainDateTimeMs: start + clap.atMediaMs });
  }

  // The clip's start according to its device's own clock (`plainDateTimeMs`, before any correction).
  const getDeviceClockStartPlainDateTimeMs = (source: Source): number | null => {
    const evidence = input.evidence.find(
      (sourceEvidence) =>
        sourceEvidence.sourceId === source.id && sourceEvidence.enabled && sourceEvidence.clock === "device",
    );
    const device = input.devices.find((inputDevice) => inputDevice.id === source.deviceId);
    return evidence ? getEffectivePlainDateTimeMs(evidence, device, input.session.timeZone) - evidence.atMediaMs : null;
  };

  const out: AnchorProposal[] = [];
  const done = new Set<Id>();

  // 1. Audio comparison per clip against every overlapping reference recording.
  for (const clip of pending) {
    const envelope = input.envelopes.get(clip.id)!;
    const guess = resolvedTimeline.placements.get(clip.id)?.startPlainDateTimeMs;
    let best: AnchorProposal | null = null;
    for (const reference of trusted) {
      const referencePlacement = resolvedTimeline.placements.get(reference.id)!;
      const isGood = (estimate: ReturnType<typeof estimateOffset>) =>
        !!estimate && estimate.score >= 0.25 && estimate.distinctness >= 1.5;
      let offsetEstimate = estimateOffset(
        input.envelopes.get(reference.id)!,
        envelope,
        guess !== undefined ? { expectedLagMs: guess - referencePlacement.startPlainDateTimeMs, searchDurationMs } : {},
      );
      // If the device clock is off by hours or days, the expected position is wrong: search the whole recording.
      if (!isGood(offsetEstimate) && guess !== undefined)
        offsetEstimate = estimateOffset(input.envelopes.get(reference.id)!, envelope);
      if (!offsetEstimate || !isGood(offsetEstimate)) continue;
      const referenceStartPlainDateTimeMs = referencePlacement.startPlainDateTimeMs + offsetEstimate.lagMs;
      const deviceClockStartPlainDateTimeMs = getDeviceClockStartPlainDateTimeMs(clip);
      // The anchor's position is the start of the recording that begins later: both surely run there.
      const candidate: AnchorProposal = {
        refSourceId: reference.id,
        refAtMediaMs: Math.max(0, offsetEstimate.lagMs),
        sourceId: clip.id,
        atMediaMs: Math.max(0, -offsetEstimate.lagMs),
        method: "audio-correlation",
        votes: 1,
        score: offsetEstimate.score,
        confidence: offsetEstimate.distinctness >= 2 ? "high" : "low",
        impliedDeviceOffsetMs:
          deviceClockStartPlainDateTimeMs === null
            ? null
            : deviceClockStartPlainDateTimeMs - referenceStartPlainDateTimeMs,
      };
      if (!best || candidate.score > best.score) best = candidate;
    }
    if (best) {
      out.push(best);
      done.add(clip.id);
    }
  }

  // 2. Claps: vote per device (or per clip without device clock) over all pairs.
  type Pair = { clip: Source; clap: Transient; ref: (typeof refEvents)[number]; value: number };
  const groups = new Map<string, Pair[]>();
  for (const clip of pending) {
    if (done.has(clip.id)) continue;
    const deviceClockStartPlainDateTimeMs = getDeviceClockStartPlainDateTimeMs(clip);
    const key = deviceClockStartPlainDateTimeMs !== null && clip.deviceId ? `dev:${clip.deviceId}` : `src:${clip.id}`;
    const list = groups.get(key) ?? [];
    for (const clap of detectTransients(input.envelopes.get(clip.id)!)) {
      for (const ref of refEvents) {
        const referenceStartPlainDateTimeMs = ref.referencePlainDateTimeMs - clap.atMediaMs;
        // With a device clock the vote is over the offset, otherwise over the clip's position.
        const value =
          deviceClockStartPlainDateTimeMs !== null
            ? deviceClockStartPlainDateTimeMs - referenceStartPlainDateTimeMs
            : referenceStartPlainDateTimeMs;
        if (deviceClockStartPlainDateTimeMs !== null && Math.abs(value) > maxOffset) continue;
        list.push({ clip, clap, ref, value });
      }
    }
    groups.set(key, list);
  }

  for (const [key, pairs] of groups) {
    if (!pairs.length) continue;
    const byDevice = key.startsWith("dev:");
    // Find clusters: for each pair count how many different clip claps fit it.
    let bestCluster: Pair[] = [];
    let bestPrior = Infinity;
    for (const pair of pairs) {
      const cluster = pairs.filter((other) => Math.abs(other.value - pair.value) <= tol);
      const distinct = new Set(cluster.map((other) => `${other.clip.id}@${other.clap.atMediaMs}`)).size;
      const bestDistinct = new Set(bestCluster.map((other) => `${other.clip.id}@${other.clap.atMediaMs}`)).size;
      // Precedence: more votes, then smaller deviation (clocks are rarely far off).
      const prior = byDevice
        ? Math.abs(pair.value)
        : Math.abs(pair.value - (resolvedTimeline.placements.get(pair.clip.id)?.startPlainDateTimeMs ?? pair.value));
      if (distinct > bestDistinct || (distinct === bestDistinct && prior < bestPrior)) {
        bestCluster = cluster;
        bestPrior = prior;
      }
    }
    const votes = new Set(bestCluster.map((pair) => `${pair.clip.id}@${pair.clap.atMediaMs}`)).size;
    const median = bestCluster.map((pair) => pair.value).sort((a, b) => a - b)[Math.floor(bestCluster.length / 2)]!;
    // Per clip propose the strongest fitting clap as anchor.
    const perClip = new Map<Id, Pair>();
    for (const pair of bestCluster) {
      const previous = perClip.get(pair.clip.id);
      if (!previous || pair.clap.riseDb + pair.ref.clap.riseDb > previous.clap.riseDb + previous.ref.clap.riseDb)
        perClip.set(pair.clip.id, pair);
    }
    for (const pair of perClip.values()) {
      out.push({
        refSourceId: pair.ref.sourceId,
        refAtMediaMs: pair.ref.clap.atMediaMs,
        sourceId: pair.clip.id,
        atMediaMs: pair.clap.atMediaMs,
        method: "clap",
        votes,
        score: Math.min(1, (pair.clap.riseDb + pair.ref.clap.riseDb) / 80),
        confidence: votes >= 2 ? "high" : "low",
        impliedDeviceOffsetMs: byDevice ? Math.round(median) : null,
      });
    }
  }
  return out;
}

function isAv(source: Source) {
  return source.sourceKind === "audio" || source.sourceKind === "video";
}
