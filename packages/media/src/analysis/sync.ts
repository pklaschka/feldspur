/**
 * Proposes anchors: for recordings whose clock is not synced yet, finds a moment that sounds the same in a recording
 * that is reliably placed.
 *
 * It combines two methods:
 * 1. Audio comparison: overlapping recordings of the same event (the same voices) via cross-correlation of the
 *   envelopes.
 * 2. Sharp sounds (a door that slams, a clap) in both recordings. A single one is ambiguous, so all clips of a device
 *   vote together on the clock offset that fits most of them.
 *
 * The result is only proposals, which the user has to accept.
 *
 * Context: “Abgleichen” (sync) step. `analyzeSession` (`packages/media/src/analysis/analyze.ts`) calls `searchAnchors`
 * after the audio analysis and stores the proposals in the project as proposed anchors (`SyncAnchor` with `proposed`).
 * Only the envelopes are used (`Envelope` from `packages/media/src/analysis/audio.ts`); no file is read.
 */
import {
  getAnchorEvidenceId,
  getDeviceClockStartPlainDateTimeMs,
  type Device,
  type DeviceClock,
  type Id,
  type Placement,
  type ResolveResult,
  type Source,
  type SyncAnchor,
  type TimeEvidence,
} from "@feldspur/core";
import { detectTransients, estimateOffset, type Envelope, type OffsetEstimate, type Transient } from "./audio.ts";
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
  method: "sharp-sound" | "audio-correlation";
  /** How many sharp sounds agree on the proposed offset; always 1 for “audio-correlation”. */
  votes: number;
  /** Strength of the proposal, 0 to 1: the quality of the correlation, or how sharp the two sounds are. */
  score: number;
  confidence: "high" | "low";
  /** Resulting clock offset of the device (if it has a device clock); positive means: the clock is fast. */
  impliedDeviceOffsetMs: number | null;
}

/**
 * Why the search compared nothing, as a value that is only there when it could not compare anything; the UI words it
 * (`apps/desktop/src/renderer/rooms/timeline`). In the order `findAnchorSearchIssue` checks them, so that the first one
 * that applies is the one to do something about.
 */
export type AnchorSearchIssue =
  /** No recording has a readable sound track. */
  | { issueKind: "noSound" }
  /** All recordings with sound come from one device, so there is nothing to compare them with. */
  | { issueKind: "oneDeviceWithSound" }
  /** Every clock is measured by an anchor already. */
  | { issueKind: "everyClockAnchored" }
  /** What is left is placed by a time the researcher typed; only an anchor by hand places it more exactly. */
  | { issueKind: "placedByHand"; sourceIds: Id[] }
  | { issueKind: "noReferenceClock" }
  | { issueKind: "referenceWithoutSound"; deviceId: Id }
  /** Recordings with sound of the reference clock have no time of day, so nothing can be measured against them. */
  | { issueKind: "referenceUntimed"; sourceIds: Id[] };

/** What the search for anchors came to. */
export interface AnchorSearch {
  proposals: AnchorProposal[];
  /** Why no two recordings were compared; `null` once at least two were. */
  anchorSearchIssue: AnchorSearchIssue | null;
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
  /** How far the offsets from two sharp sounds may differ and still count as the same. */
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
  /** What the clock of a recording to measure is estimated to be off; `null` while nothing is known of it. */
  getEstimatedClock: (clip: Source) => EstimatedClock | null;
}

/** How far a clock is off as someone estimated it, and how exact that is. */
interface EstimatedClock {
  offsetMs: number;
  /** ± uncertainty of the offset, as stored with the estimate. */
  uncertaintyMs: number;
}

/** A sharp sound in a reference recording. */
interface ReferenceSharpSound {
  sourceId: Id;
  sharpSound: Transient;
  /** When it sounded, by the place of the recording. */
  sharpSoundPlainDateTimeMs: PlainDateTimeMs;
}

/** A sharp sound of a clip and one of a reference recording that may be the same sound. */
interface SharpSoundPair {
  clip: Source;
  sharpSound: Transient;
  referenceSharpSound: ReferenceSharpSound;
  /** What the pair votes for if they are the same: how far the device's clock is off, or, without one, where the clip
   * starts (as `PlainDateTimeMs`). */
  votedMs: number;
}

/** Pairs of sharp sounds that vote on the same value. */
interface SharpSoundPairGroup {
  /**
   * Whether they vote on the offset of a device clock. If not, they vote on the start of a single clip
   * (`SharpSoundPair.votedMs`).
   */
  votesOnClockOffset: boolean;
  sharpSoundPairs: SharpSoundPair[];
}

/** The limits of the search where the caller sets none. */
const DEFAULT_SEARCH_LIMITS: Required<ProposeOptions> = {
  toleranceMs: toMilliseconds({ milliseconds: 150 }),
  // Clocks can be far off (time zone forgotten, date never set); small offsets still win.
  maxOffsetMs: toMilliseconds({ days: 400 }),
  searchDurationMs: toMilliseconds({ minutes: 10 }),
};

/** From this quality of the correlation on (0 to 1) two sound tracks count as alike. */
const MIN_CORRELATION_SCORE = 0.25;

/** The best match has to stand out from the second best by this factor, or it is one of many. */
const MIN_CORRELATION_DISTINCTNESS = 1.5;

/** From this factor on a match of two sound tracks is unambiguous. */
const HIGH_CONFIDENCE_DISTINCTNESS = 2;

/** A single sharp sound can match any other one. If this many agree on the same offset, it is no coincidence. */
const HIGH_CONFIDENCE_SHARP_SOUND_COUNT = 2;

/** A proposal gets the full score if the rises (`riseDb`) of its two sharp sounds add up to this. */
const FULL_SCORE_RISE_SUM_DB = 80;

/**
 * The smallest tolerance for a weak match (a single sharp sound, vaguely similar tracks) if the clock offset was
 * estimated. Such a match only counts if it is within the uncertainty of the estimate (“± 5 min”); further away it is
 * likely a coincidence, as almost any sharp sound finds a similar one within ten minutes of a market.
 * The tolerance is at least this long, even for estimates that claim to be more exact, because people read and announce
 * the time to the minute. It is at most the search window (`searchDurationMs`).
 */
const MIN_WEAK_PROPOSAL_DISTANCE_MS = toMilliseconds({ minutes: 1 });

/**
 * Proposals for the clocks not yet measured by an anchor: those with no offset at all, and those whose offset is only
 * an estimate (typed, “Uhr stimmt”, or from an announced time), which an anchor replaces. So a clock whose anchor was
 * deleted is searched again even where an estimate takes the anchor's place.
 */
export function searchAnchors(input: ProposeInput, options: ProposeOptions = {}): AnchorSearch {
  const plan = getComparisonPlan(input);
  const comparedClips = plan.recordingsToMeasure.filter((clip) => plan.getReferences(clip).length > 0);
  if (comparedClips.length === 0) return { proposals: [], anchorSearchIssue: findAnchorSearchIssue(input, plan) };
  return {
    proposals: proposeAnchors(input, { ...plan, recordingsToMeasure: comparedClips }, options),
    anchorSearchIssue: null,
  };
}

/** All proposals: first from comparing audio tracks, then from sharp sounds for the recordings that are left. */
function proposeAnchors(input: ProposeInput, plan: ComparisonPlan, options: ProposeOptions): AnchorProposal[] {
  const searchLimits: Required<ProposeOptions> = { ...DEFAULT_SEARCH_LIMITS, ...options };
  const correlationProposals = plan.recordingsToMeasure.flatMap(
    (clip) => findCorrelationProposal(input, plan, clip, searchLimits) ?? [],
  );
  const matchedSourceIds = new Set(correlationProposals.map((proposal) => proposal.sourceId));
  const sharpSoundPairGroups = getSharpSoundPairGroups(input, plan, matchedSourceIds, searchLimits);
  return [
    ...correlationProposals,
    ...sharpSoundPairGroups.flatMap((sharpSoundPairGroup) =>
      getSharpSoundProposals(input, plan, sharpSoundPairGroup, searchLimits),
    ),
  ];
}

/** The strongest match of a clip's sound with one of its reference recordings; `null` if it sounds like none. */
function findCorrelationProposal(
  input: ProposeInput,
  plan: ComparisonPlan,
  clip: Source,
  searchLimits: Required<ProposeOptions>,
): AnchorProposal | null {
  let bestProposal: AnchorProposal | null = null;
  for (const reference of plan.getReferences(clip)) {
    const lagEstimate = estimateClipLag(input, plan, clip, reference, searchLimits);
    if (!isUsableCorrelation(lagEstimate)) continue;
    const proposal = toCorrelationProposal(input, clip, reference, lagEstimate);
    if (isChanceBesideEstimate(proposal, plan.getEstimatedClock(clip), searchLimits)) continue;
    if (!bestProposal || proposal.score > bestProposal.score) bestProposal = proposal;
  }
  return bestProposal;
}

/** Compares the sound of a clip with that of a reference recording, around the clip's expected position first. */
function estimateClipLag(
  input: ProposeInput,
  plan: ComparisonPlan,
  clip: Source,
  reference: Source,
  { searchDurationMs }: Required<ProposeOptions>,
): OffsetEstimate | null {
  const { placements } = input.resolvedTimeline;
  const clipEnvelope = input.envelopes.get(clip.id)!;
  const referenceEnvelope = input.envelopes.get(reference.id)!;
  const expectedStartPlainDateTimeMs = placements.get(clip.id)?.startPlainDateTimeMs;
  if (expectedStartPlainDateTimeMs === undefined) return estimateOffset(referenceEnvelope, clipEnvelope);
  const expectedLagMs = expectedStartPlainDateTimeMs - placements.get(reference.id)!.startPlainDateTimeMs;
  const lagEstimate = estimateOffset(referenceEnvelope, clipEnvelope, { expectedLagMs, searchDurationMs });
  // If the device clock is off by hours or days, the expected position is wrong: search the whole recording. Not
  // where someone said how far the clock is off: a match hours away from that is chance.
  if (isUsableCorrelation(lagEstimate) || plan.getEstimatedClock(clip) !== null) return lagEstimate;
  return estimateOffset(referenceEnvelope, clipEnvelope);
}

/** Whether two sound tracks are alike enough, and in one place only, to propose an anchor. */
function isUsableCorrelation(lagEstimate: OffsetEstimate | null): lagEstimate is OffsetEstimate {
  return (
    !!lagEstimate &&
    lagEstimate.score >= MIN_CORRELATION_SCORE &&
    lagEstimate.distinctness >= MIN_CORRELATION_DISTINCTNESS
  );
}

function toCorrelationProposal(
  input: ProposeInput,
  clip: Source,
  reference: Source,
  { lagMs, score, distinctness }: OffsetEstimate,
): AnchorProposal {
  const startPlainDateTimeMs = input.resolvedTimeline.placements.get(reference.id)!.startPlainDateTimeMs + lagMs;
  const deviceClockStartPlainDateTimeMs = findDeviceClockStartPlainDateTimeMs(input, clip);
  return {
    // The anchor's position is the start of the recording that begins later: both surely run there.
    refSourceId: reference.id,
    refAtMediaMs: Math.max(0, lagMs),
    sourceId: clip.id,
    atMediaMs: Math.max(0, -lagMs),
    method: "audio-correlation",
    votes: 1,
    score,
    confidence: distinctness >= HIGH_CONFIDENCE_DISTINCTNESS ? "high" : "low",
    impliedDeviceOffsetMs:
      deviceClockStartPlainDateTimeMs === null ? null : deviceClockStartPlainDateTimeMs - startPlainDateTimeMs,
  };
}

/** The clip's start according to its device's own clock, before any correction; `null` without such a time. */
function findDeviceClockStartPlainDateTimeMs(input: ProposeInput, source: Source): PlainDateTimeMs | null {
  const deviceClockEvidence = findDeviceClockEvidence(input, source);
  const device = input.devices.find((inputDevice) => inputDevice.id === source.deviceId);
  return deviceClockEvidence
    ? getDeviceClockStartPlainDateTimeMs(deviceClockEvidence, device, input.session.timeZone)
    : null;
}

/**
 * Pairs every sharp sound of the clips with every one of their references. The pairs are grouped by what they vote on:
 * all clips of a device together, or a single clip that has no device clock.
 *
 * @param matchedSourceIds Clips that already have a proposal; they do not vote.
 */
function getSharpSoundPairGroups(
  input: ProposeInput,
  plan: ComparisonPlan,
  matchedSourceIds: ReadonlySet<Id>,
  searchLimits: Required<ProposeOptions>,
): SharpSoundPairGroup[] {
  const referenceSharpSounds = getReferenceSharpSounds(input, plan);
  const sharpSoundPairGroupByKey = new Map<string, SharpSoundPairGroup>();
  for (const clip of plan.recordingsToMeasure) {
    if (matchedSourceIds.has(clip.id)) continue;
    // Without a device there is no clock to measure, even if the recording has a clock time: it votes on its own start.
    const deviceClockStartPlainDateTimeMs = clip.deviceId ? findDeviceClockStartPlainDateTimeMs(input, clip) : null;
    const votesOnClockOffset = deviceClockStartPlainDateTimeMs !== null;
    const groupKey = votesOnClockOffset ? `device ${clip.deviceId}` : `source ${clip.id}`;
    const sharpSoundPairGroup = sharpSoundPairGroupByKey.get(groupKey) ?? { votesOnClockOffset, sharpSoundPairs: [] };
    sharpSoundPairGroup.sharpSoundPairs.push(
      ...getSharpSoundPairs(input, plan, clip, deviceClockStartPlainDateTimeMs, referenceSharpSounds, searchLimits),
    );
    sharpSoundPairGroupByKey.set(groupKey, sharpSoundPairGroup);
  }
  return [...sharpSoundPairGroupByKey.values()].filter(
    (sharpSoundPairGroup) => sharpSoundPairGroup.sharpSoundPairs.length > 0,
  );
}

/** The sharp sounds of all reference recordings, each with the time it occurred. */
function getReferenceSharpSounds(input: ProposeInput, plan: ComparisonPlan): ReferenceSharpSound[] {
  const references = new Set(plan.recordingsToMeasure.flatMap(plan.getReferences));
  return [...references].flatMap((reference) => {
    const { startPlainDateTimeMs } = input.resolvedTimeline.placements.get(reference.id)!;
    return detectTransients(input.envelopes.get(reference.id)!).map((sharpSound) => ({
      sourceId: reference.id,
      sharpSound,
      sharpSoundPlainDateTimeMs: startPlainDateTimeMs + sharpSound.atMediaMs,
    }));
  });
}

/**
 * Pairs every sharp sound of a clip with every one of its references, except where the clock would be off by more than
 * is allowed.
 */
function getSharpSoundPairs(
  input: ProposeInput,
  plan: ComparisonPlan,
  clip: Source,
  deviceClockStartPlainDateTimeMs: PlainDateTimeMs | null,
  referenceSharpSounds: readonly ReferenceSharpSound[],
  { maxOffsetMs, searchDurationMs }: Required<ProposeOptions>,
): SharpSoundPair[] {
  const referenceIds = new Set(plan.getReferences(clip).map((reference) => reference.id));
  const referenceSharpSoundsOfClip = referenceSharpSounds.filter(({ sourceId }) => referenceIds.has(sourceId));
  const estimatedClock = plan.getEstimatedClock(clip);
  const isWithinReach = ({ votedMs }: SharpSoundPair) =>
    (deviceClockStartPlainDateTimeMs === null || Math.abs(votedMs) <= maxOffsetMs) &&
    (estimatedClock === null || Math.abs(votedMs - estimatedClock.offsetMs) <= searchDurationMs);
  return detectTransients(input.envelopes.get(clip.id)!)
    .flatMap((sharpSound) =>
      referenceSharpSoundsOfClip.map((referenceSharpSound): SharpSoundPair => {
        const startPlainDateTimeMs = referenceSharpSound.sharpSoundPlainDateTimeMs - sharpSound.atMediaMs;
        const votedMs =
          deviceClockStartPlainDateTimeMs === null
            ? startPlainDateTimeMs
            : deviceClockStartPlainDateTimeMs - startPlainDateTimeMs;
        return { clip, sharpSound, referenceSharpSound, votedMs };
      }),
    )
    .filter(isWithinReach);
}

/** The proposals of a group: for each clip, the sharpest pair that fits the offset the group agrees on. */
function getSharpSoundProposals(
  input: ProposeInput,
  plan: ComparisonPlan,
  sharpSoundPairGroup: SharpSoundPairGroup,
  searchLimits: Required<ProposeOptions>,
): AnchorProposal[] {
  const cluster = findBestSharpSoundCluster(input, plan, sharpSoundPairGroup, searchLimits);
  const votes = countClipSharpSounds(cluster);
  const impliedDeviceOffsetMs = sharpSoundPairGroup.votesOnClockOffset ? Math.round(getMedianVotedMs(cluster)) : null;
  return getSteepestSharpSoundPairPerClip(cluster).flatMap((sharpSoundPair) => {
    const proposal: AnchorProposal = {
      refSourceId: sharpSoundPair.referenceSharpSound.sourceId,
      refAtMediaMs: sharpSoundPair.referenceSharpSound.sharpSound.atMediaMs,
      sourceId: sharpSoundPair.clip.id,
      atMediaMs: sharpSoundPair.sharpSound.atMediaMs,
      method: "sharp-sound",
      votes,
      score: Math.min(1, getRiseSumDb(sharpSoundPair) / FULL_SCORE_RISE_SUM_DB),
      confidence: votes >= HIGH_CONFIDENCE_SHARP_SOUND_COUNT ? "high" : "low",
      impliedDeviceOffsetMs,
    };
    return isChanceBesideEstimate(proposal, plan.getEstimatedClock(sharpSoundPair.clip), searchLimits)
      ? []
      : [proposal];
  });
}

/**
 * The largest set of pairs that vote for the same value (within `toleranceMs`), counted by the sharp sounds of the
 * clips. If several are equally large, the one closest to the expected value wins, as clocks are rarely far off.
 */
function findBestSharpSoundCluster(
  input: ProposeInput,
  plan: ComparisonPlan,
  { votesOnClockOffset, sharpSoundPairs }: SharpSoundPairGroup,
  { toleranceMs }: Required<ProposeOptions>,
): SharpSoundPair[] {
  /** How far a pair's vote is from the estimated offset (or none), or from where the clip is now. */
  const getDistanceMs = ({ clip, votedMs }: SharpSoundPair) => {
    const expectedMs = votesOnClockOffset
      ? (plan.getEstimatedClock(clip)?.offsetMs ?? 0)
      : (input.resolvedTimeline.placements.get(clip.id)?.startPlainDateTimeMs ?? votedMs);
    return Math.abs(votedMs - expectedMs);
  };
  let bestCluster: SharpSoundPair[] = [];
  let bestSharpSoundCount = 0;
  let bestDistanceMs = Infinity;
  for (const sharpSoundPair of sharpSoundPairs) {
    const cluster = sharpSoundPairs.filter(
      (otherPair) => Math.abs(otherPair.votedMs - sharpSoundPair.votedMs) <= toleranceMs,
    );
    const sharpSoundCount = countClipSharpSounds(cluster);
    const distanceMs = getDistanceMs(sharpSoundPair);
    if (
      sharpSoundCount < bestSharpSoundCount ||
      (sharpSoundCount === bestSharpSoundCount && distanceMs >= bestDistanceMs)
    )
      continue;
    bestCluster = cluster;
    bestSharpSoundCount = sharpSoundCount;
    bestDistanceMs = distanceMs;
  }
  return bestCluster;
}

/**
 * How many different sharp sounds of the clips are in the pairs. One can be in several pairs, with different reference
 * sounds.
 */
function countClipSharpSounds(sharpSoundPairs: readonly SharpSoundPair[]): number {
  return new Set(sharpSoundPairs.map(({ clip, sharpSound }) => `${clip.id}@${sharpSound.atMediaMs}`)).size;
}

function getMedianVotedMs(sharpSoundPairs: readonly SharpSoundPair[]): number {
  return sharpSoundPairs.map(({ votedMs }) => votedMs).toSorted((a, b) => a - b)[
    Math.floor(sharpSoundPairs.length / 2)
  ]!;
}

/** For each clip, the pair whose two sharp sounds rise most steeply. */
function getSteepestSharpSoundPairPerClip(sharpSoundPairs: readonly SharpSoundPair[]): SharpSoundPair[] {
  const steepestPairByClipId = new Map<Id, SharpSoundPair>();
  for (const sharpSoundPair of sharpSoundPairs) {
    const steepestPair = steepestPairByClipId.get(sharpSoundPair.clip.id);
    if (!steepestPair || getRiseSumDb(sharpSoundPair) > getRiseSumDb(steepestPair))
      steepestPairByClipId.set(sharpSoundPair.clip.id, sharpSoundPair);
  }
  return [...steepestPairByClipId.values()];
}

/** The rises of the two sharp sounds of a pair, added up. */
function getRiseSumDb({ sharpSound, referenceSharpSound }: SharpSoundPair): number {
  return sharpSound.riseDb + referenceSharpSound.sharpSound.riseDb;
}

/**
 * Whether a weak match (a single sharp sound, vaguely similar tracks) is probably a coincidence, because it is further
 * from the estimated offset than the estimate's uncertainty allows. Without an estimate this is always `false`: the
 * match is then the only clue.
 */
function isChanceBesideEstimate(
  { confidence, impliedDeviceOffsetMs }: AnchorProposal,
  estimatedClock: EstimatedClock | null,
  { searchDurationMs }: Required<ProposeOptions>,
): boolean {
  if (confidence === "high" || impliedDeviceOffsetMs === null || estimatedClock === null) return false;
  const maxDistanceMs = Math.min(
    Math.max(estimatedClock.uncertaintyMs, MIN_WEAK_PROPOSAL_DISTANCE_MS),
    searchDurationMs,
  );
  return Math.abs(impliedDeviceOffsetMs - estimatedClock.offsetMs) > maxDistanceMs;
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
  const hasEstimatedClock = (source: Source) =>
    isEstimatedOffsetBasis(getClock(source)?.basis) && findDeviceClockEvidence(input, source) !== undefined;
  return {
    recordingsWithSound,
    recordingsToMeasure: recordingsWithSound.filter(
      (source) => !placedRecordingIds.has(source.id) || hasEstimatedClock(source),
    ),
    getReferences: (clip) =>
      (hasEstimatedClock(clip) ? settledRecordings : placedRecordings).filter(
        (reference) => reference.deviceId !== clip.deviceId || !clip.deviceId,
      ),
    getEstimatedClock: (clip) => {
      const clock = getClock(clip);
      if (!clock || clock.offsetMs === null || !hasEstimatedClock(clip)) return null;
      return { offsetMs: clock.offsetMs, uncertaintyMs: clock.uncertaintyMs };
    },
  };
}

/**
 * Whether the place of a recording rests on the reference clock, a time typed for it or a chain of anchors that leads
 * to one of the two, and not on a clock that is only estimated.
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
function findAnchorSearchIssue(
  input: ProposeInput,
  { recordingsWithSound, recordingsToMeasure }: ComparisonPlan,
): AnchorSearchIssue {
  if (recordingsWithSound.length === 0) return { issueKind: "noSound" };
  if (new Set(recordingsWithSound.map((source) => source.deviceId ?? source.id)).size === 1)
    return { issueKind: "oneDeviceWithSound" };
  const { deviceClocks, placements } = input.resolvedTimeline;
  if (recordingsToMeasure.length === 0) {
    const recordingsPlacedByHand = recordingsWithSound.filter(
      (source) => source.deviceId && deviceClocks.get(source.deviceId)?.offsetMs == null,
    );
    if (recordingsPlacedByHand.length === 0) return { issueKind: "everyClockAnchored" };
    return { issueKind: "placedByHand", sourceIds: recordingsPlacedByHand.map((source) => source.id) };
  }
  const referenceDevice = input.devices.find((device) => device.isReference);
  if (!referenceDevice) return { issueKind: "noReferenceClock" };
  const referenceRecordings = recordingsWithSound.filter((source) => source.deviceId === referenceDevice.id);
  const untimedRecordings = referenceRecordings.filter((source) => !placements.has(source.id));
  if (untimedRecordings.length === 0) return { issueKind: "referenceWithoutSound", deviceId: referenceDevice.id };
  return { issueKind: "referenceUntimed", sourceIds: untimedRecordings.map((source) => source.id) };
}

/** Whether a place comes from the recording itself, whatever its device's clock says. */
function isPlacedOnItsOwn(placementBasisKind: Placement["basis"]["kind"]): boolean {
  return placementBasisKind === "manual" || placementBasisKind === "anchor";
}

/** Whether an offset is only an estimate that an anchor replaces: typed by hand, or from an announced time. */
function isEstimatedOffsetBasis(offsetBasis: DeviceClock["basis"] | undefined): boolean {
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
