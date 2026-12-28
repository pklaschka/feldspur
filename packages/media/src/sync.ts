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
 * Context: “Abgleichen” (align) step. `analyzeSession` (`packages/media/src/analyze.ts`) calls `searchAnchors` after
 * the audio analysis and stores the proposals as proposed anchors (`SyncAnchor` with `proposed`) in the project.
 * Computation happens only on the envelopes (`Envelope` from `packages/media/src/audio.ts`), no file is read.
 */
import {
  getAnchorEvidenceId,
  getEffectivePlainDateTimeMs,
  type Device,
  type DeviceClock,
  type Id,
  type Placement,
  type ResolveResult,
  type Source,
  type SyncAnchor,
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

/**
 * Why the search compared nothing, as values; the UI words it (`apps/desktop/src/renderer/rooms/timeline`). In the order
 * `findSearchObstacle` checks them, so that the first one that applies is the one to do something about.
 */
export type AnchorSearchObstacle =
  /** No recording has a readable sound track. */
  | { obstacleKind: "noSound" }
  /** All recordings with sound come from one device, so there is nothing to compare them with. */
  | { obstacleKind: "oneDeviceWithSound" }
  /** Every clock is measured by an anchor already. */
  | { obstacleKind: "everyClockAnchored" }
  /** What is left lies where the researcher typed its time; only an anchor by hand places it more exactly. */
  | { obstacleKind: "placedByHand"; sourceIds: Id[] }
  | { obstacleKind: "noReferenceClock" }
  | { obstacleKind: "referenceWithoutSound"; deviceId: Id }
  /** Recordings with sound of the reference clock have no time of day, so nothing can be measured against them. */
  | { obstacleKind: "referenceUntimed"; sourceIds: Id[] };

/** What the search for anchors came to. */
export interface AnchorSearch {
  proposals: AnchorProposal[];
  /** Why no two recordings were compared; `null` once at least two were. */
  obstacle: AnchorSearchObstacle | null;
}

/** State of the session (like `ResolveInput` from `packages/core/src/resolve.ts`), its timeline and the envelopes. */
export interface ProposeInput {
  sources: Source[];
  devices: Device[];
  evidence: TimeEvidence[];
  session: { timeZone: string };
  /** The anchors of the session: they say which clock was measured against which. */
  anchors: SyncAnchor[];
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

/** Which recordings are compared with which. */
interface ComparisonPlan {
  /** Recordings with a usable envelope. */
  recordingsWithSound: Source[];
  /** Recordings whose clock is to be measured. */
  recordingsToMeasure: Source[];
  /** The placed recordings one of those is compared with. */
  getReferences: (clip: Source) => Source[];
  /** The offset the clock of a recording to measure is estimated to have; `null` while nothing is known of it. */
  getEstimatedOffsetMs: (clip: Source) => number | null;
}

/**
 * Beside a clock that someone estimated, a weak match counts only this close to the estimate. Who reads a watch or
 * announces the time to the minute is off by a minute at most; a single clap or a vague likeness further away is
 * chance, as in ten minutes of a market almost any clap finds another one.
 */
const MAX_WEAK_PROPOSAL_DISTANCE_MS = toMilliseconds({ minutes: 1 });

/**
 * Proposals for the clocks not yet measured by an anchor: those with no offset at all, and those whose offset is only
 * an estimate (typed, “Uhr stimmt”, or from an announced time), which an anchor replaces. So a clock whose anchor was
 * deleted is searched again even where an estimate takes the anchor's place.
 */
export function searchAnchors(input: ProposeInput, options: ProposeOptions = {}): AnchorSearch {
  const plan = getComparisonPlan(input);
  const comparedClips = plan.recordingsToMeasure.filter((clip) => plan.getReferences(clip).length > 0);
  if (comparedClips.length === 0) return { proposals: [], obstacle: findSearchObstacle(input, plan) };
  return { proposals: proposeAnchors(input, { ...plan, recordingsToMeasure: comparedClips }, options), obstacle: null };
}

function proposeAnchors(input: ProposeInput, plan: ComparisonPlan, options: ProposeOptions): AnchorProposal[] {
  const tol = options.toleranceMs ?? 150;
  // Clocks can be far off (time zone forgotten, date never set); small offsets still win.
  const maxOffset = options.maxOffsetMs ?? toMilliseconds({ days: 400 });
  const searchDurationMs = options.searchDurationMs ?? toMilliseconds({ minutes: 10 });
  const { resolvedTimeline } = input;

  const { recordingsToMeasure, getReferences, getEstimatedOffsetMs } = plan;

  // Sync signals of the reference side in real time.
  const refEvents: { sourceId: Id; clap: Transient; referencePlainDateTimeMs: PlainDateTimeMs }[] = [];
  for (const trustedSource of new Set(recordingsToMeasure.flatMap(getReferences))) {
    const start = resolvedTimeline.placements.get(trustedSource.id)!.startPlainDateTimeMs;
    for (const clap of detectTransients(input.envelopes.get(trustedSource.id)!))
      refEvents.push({ sourceId: trustedSource.id, clap, referencePlainDateTimeMs: start + clap.atMediaMs });
  }

  // The clip's start according to its device's own clock (`plainDateTimeMs`, before any correction).
  const getDeviceClockStartPlainDateTimeMs = (source: Source): number | null => {
    const evidence = findDeviceClockEvidence(input, source);
    const device = input.devices.find((inputDevice) => inputDevice.id === source.deviceId);
    return evidence ? getEffectivePlainDateTimeMs(evidence, device, input.session.timeZone) - evidence.atMediaMs : null;
  };

  const out: AnchorProposal[] = [];
  const done = new Set<Id>();

  // 1. Audio comparison per clip against every overlapping reference recording.
  for (const clip of recordingsToMeasure) {
    const envelope = input.envelopes.get(clip.id)!;
    const guess = resolvedTimeline.placements.get(clip.id)?.startPlainDateTimeMs;
    let best: AnchorProposal | null = null;
    for (const reference of getReferences(clip)) {
      const referencePlacement = resolvedTimeline.placements.get(reference.id)!;
      const isGood = (estimate: ReturnType<typeof estimateOffset>) =>
        !!estimate && estimate.score >= 0.25 && estimate.distinctness >= 1.5;
      let offsetEstimate = estimateOffset(
        input.envelopes.get(reference.id)!,
        envelope,
        guess !== undefined ? { expectedLagMs: guess - referencePlacement.startPlainDateTimeMs, searchDurationMs } : {},
      );
      // If the device clock is off by hours or days, the expected position is wrong: search the whole recording. Not
      // where someone said how far the clock is off: a match hours away from that is chance.
      if (!isGood(offsetEstimate) && guess !== undefined && getEstimatedOffsetMs(clip) === null)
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
      if (isChanceBesideEstimate(candidate, getEstimatedOffsetMs(clip))) continue;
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
  for (const clip of recordingsToMeasure) {
    if (done.has(clip.id)) continue;
    const deviceClockStartPlainDateTimeMs = getDeviceClockStartPlainDateTimeMs(clip);
    const key = deviceClockStartPlainDateTimeMs !== null && clip.deviceId ? `dev:${clip.deviceId}` : `src:${clip.id}`;
    const list = groups.get(key) ?? [];
    const referenceIds = new Set(getReferences(clip).map((reference) => reference.id));
    const estimatedOffsetMs = getEstimatedOffsetMs(clip);
    const refEventsOfClip = refEvents.filter((ref) => referenceIds.has(ref.sourceId));
    for (const clap of detectTransients(input.envelopes.get(clip.id)!)) {
      for (const ref of refEventsOfClip) {
        const referenceStartPlainDateTimeMs = ref.referencePlainDateTimeMs - clap.atMediaMs;
        // With a device clock the vote is over the offset, otherwise over the clip's position.
        const value =
          deviceClockStartPlainDateTimeMs !== null
            ? deviceClockStartPlainDateTimeMs - referenceStartPlainDateTimeMs
            : referenceStartPlainDateTimeMs;
        if (deviceClockStartPlainDateTimeMs !== null && Math.abs(value) > maxOffset) continue;
        if (estimatedOffsetMs !== null && Math.abs(value - estimatedOffsetMs) > searchDurationMs) continue;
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
      // Precedence: more votes, then smaller deviation from the estimate or from none (clocks are rarely far off).
      const prior = byDevice
        ? Math.abs(pair.value - (getEstimatedOffsetMs(pair.clip) ?? 0))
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
      const proposal: AnchorProposal = {
        refSourceId: pair.ref.sourceId,
        refAtMediaMs: pair.ref.clap.atMediaMs,
        sourceId: pair.clip.id,
        atMediaMs: pair.clap.atMediaMs,
        method: "clap",
        votes,
        score: Math.min(1, (pair.clap.riseDb + pair.ref.clap.riseDb) / 80),
        confidence: votes >= 2 ? "high" : "low",
        impliedDeviceOffsetMs: byDevice ? Math.round(median) : null,
      };
      if (!isChanceBesideEstimate(proposal, getEstimatedOffsetMs(pair.clip))) out.push(proposal);
    }
  }
  return out;
}

/**
 * Whether a match says nothing against the offset someone estimated: a weak one (a single clap, a vague likeness of the
 * tracks) far from the estimate (`MAX_WEAK_PROPOSAL_DISTANCE_MS`). Without an estimate it stays, as the only clue.
 */
function isChanceBesideEstimate(
  { confidence, impliedDeviceOffsetMs }: AnchorProposal,
  estimatedOffsetMs: number | null,
): boolean {
  if (confidence === "high" || impliedDeviceOffsetMs === null || estimatedOffsetMs === null) return false;
  return Math.abs(impliedDeviceOffsetMs - estimatedOffsetMs) > MAX_WEAK_PROPOSAL_DISTANCE_MS;
}

/**
 * Sorts the recordings with sound into those to measure and those to measure against.
 *
 * A recording is a reference once it is placed: by hand, via an anchor, or by a clock with a known offset. One whose
 * clock is only estimated is to be measured as well, but only against settled recordings: against another estimate, two
 * estimates would measure each other.
 */
function getComparisonPlan(input: ProposeInput): ComparisonPlan {
  const { deviceClocks, placements } = input.resolvedTimeline;
  const recordingsWithSound = input.sources.filter((source) => isAv(source) && input.envelopes.has(source.id));
  const getClock = (source: Source) => (source.deviceId ? deviceClocks.get(source.deviceId) : undefined);
  const placedRecordings = recordingsWithSound.filter((source) => {
    const placement = placements.get(source.id);
    return !!placement && (isPlacedOnItsOwn(placement.basis.kind) || getClock(source)?.offsetMs != null);
  });
  const settledRecordings = placedRecordings.filter((source) => isSettled(input, source, new Set()));
  const placedRecordingIds = new Set(placedRecordings.map((source) => source.id));
  const isEstimated = (source: Source) =>
    isEstimate(getClock(source)?.basis) && findDeviceClockEvidence(input, source) !== undefined;
  return {
    recordingsWithSound,
    recordingsToMeasure: recordingsWithSound.filter(
      (source) => !placedRecordingIds.has(source.id) || isEstimated(source),
    ),
    getReferences: (clip) =>
      (isEstimated(clip) ? settledRecordings : placedRecordings).filter(
        (reference) => reference.deviceId !== clip.deviceId || !clip.deviceId,
      ),
    getEstimatedOffsetMs: (clip) => (isEstimated(clip) ? (getClock(clip)?.offsetMs ?? null) : null),
  };
}

/**
 * Whether the place of a recording rests on the reference clock, a time typed for it or a chain of anchors that leads to
 * one of the two, and not on a clock that is only estimated.
 *
 * @param seenSourceIds Recordings already asked on the way here, so that anchors in a circle end.
 */
function isSettled(input: ProposeInput, source: Source, seenSourceIds: Set<Id>): boolean {
  if (seenSourceIds.has(source.id)) return false;
  seenSourceIds.add(source.id);
  const { deviceClocks, placements } = input.resolvedTimeline;
  const basis = placements.get(source.id)?.basis;
  if (basis?.kind === "manual") return true;
  const clock = source.deviceId ? deviceClocks.get(source.deviceId) : undefined;
  if (clock?.basis === "reference") return true;
  const anchor = input.anchors.find(({ id }) =>
    basis?.kind === "anchor" ? basis.evidenceId === getAnchorEvidenceId(id, source.id) : id === clock?.viaAnchorId,
  );
  if (!anchor) return false;
  const endpoints = [anchor.a, anchor.b].map((point) => input.sources.find(({ id }) => id === point.sourceId));
  const knownSource = endpoints.find((endpoint) => endpoint && endpoint.id !== source.id && isKnownSide(endpoint));
  return knownSource !== undefined && isSettled(input, knownSource, seenSourceIds);

  /** For a clock, the end of the anchor on another device; for a single recording, the other recording. */
  function isKnownSide(endpoint: Source) {
    return basis?.kind === "anchor" || endpoint.deviceId !== source.deviceId;
  }
}

/** Why there is no pair to compare; the caller has found none. */
function findSearchObstacle(
  input: ProposeInput,
  { recordingsWithSound, recordingsToMeasure }: ComparisonPlan,
): AnchorSearchObstacle {
  if (recordingsWithSound.length === 0) return { obstacleKind: "noSound" };
  if (new Set(recordingsWithSound.map((source) => source.deviceId ?? source.id)).size === 1)
    return { obstacleKind: "oneDeviceWithSound" };
  const { deviceClocks, placements } = input.resolvedTimeline;
  if (recordingsToMeasure.length === 0) {
    const recordingsPlacedByHand = recordingsWithSound.filter(
      (source) => source.deviceId && deviceClocks.get(source.deviceId)?.offsetMs == null,
    );
    if (recordingsPlacedByHand.length === 0) return { obstacleKind: "everyClockAnchored" };
    return { obstacleKind: "placedByHand", sourceIds: recordingsPlacedByHand.map((source) => source.id) };
  }
  const referenceDevice = input.devices.find((device) => device.isReference);
  if (!referenceDevice) return { obstacleKind: "noReferenceClock" };
  const referenceRecordings = recordingsWithSound.filter((source) => source.deviceId === referenceDevice.id);
  const untimedRecordings = referenceRecordings.filter((source) => !placements.has(source.id));
  if (untimedRecordings.length === 0) return { obstacleKind: "referenceWithoutSound", deviceId: referenceDevice.id };
  return { obstacleKind: "referenceUntimed", sourceIds: untimedRecordings.map((source) => source.id) };
}

/** Whether a place comes from the recording itself, whatever its device's clock says. */
function isPlacedOnItsOwn(placementBasisKind: Placement["basis"]["kind"]): boolean {
  return placementBasisKind === "manual" || placementBasisKind === "anchor";
}

/** Whether an offset is only an estimate that an anchor replaces: typed by hand, or from an announced time. */
function isEstimate(offsetBasis: DeviceClock["basis"] | undefined): boolean {
  return offsetBasis === "manual" || offsetBasis === "spoken";
}

/** What the clock of its device showed for a recording. */
function findDeviceClockEvidence(input: ProposeInput, source: Source): TimeEvidence | undefined {
  return input.evidence.find(
    (evidence) => evidence.sourceId === source.id && evidence.enabled && evidence.clock === "device",
  );
}

function isAv(source: Source) {
  return source.sourceKind === "audio" || source.sourceKind === "video";
}
