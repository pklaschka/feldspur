/**
 * The session's devices in its view (`DeviceView`, `view.ts`): each with its clock as the time resolution knows it,
 * and similar conflicts of several of its files as one group (`ConflictGroupView`).
 */
import type {
  Device,
  EvidenceComparison,
  Id,
  Placement,
  PlacementBasis,
  SourceKind,
  StampMeaning,
  TimeEvidence,
} from "@feldspur/core";
import type { ConflictGroupView, DeviceView } from "../../shared/api/index.ts";
import { getPersonShort } from "@feldspur/core/person-short";
import { getPersonNameOfDevice, type SessionViewBasis } from "./view-basis.ts";

/** An open conflict of one file: the evidence its place rests on against the one that contradicts it most. */
interface ConflictCase {
  sourceId: Id;
  deviceId: Id;
  placementBasisKind: PlacementBasis["kind"];
  strongestContradiction: EvidenceComparison;
}

/** The kinds of sources in the order in which one of them stands for a whole device. */
const SOURCE_KIND_RANK = ["video", "audio", "photo", "diary", "gps", "note", "other"] as const;

/**
 * The kind that stands for a device, for its icon and color: the first of video, audio, photo, diary … that one of
 * its sources has.
 *
 * @param kinds The kinds of the device's sources; `other` for a device without sources.
 */
export function findDominantSourceKind(kinds: readonly SourceKind[]): SourceKind {
  return SOURCE_KIND_RANK.find((sourceKind) => kinds.includes(sourceKind)) ?? "other";
}

/** All devices of the session, including those without a clock of their own (diary). */
export function getDeviceViews(basis: SessionViewBasis): DeviceView[] {
  return basis.timelineInput.devices.map((device) => getDeviceView(basis, device));
}

/**
 * The devices that need syncing. Devices without a clock of their own (only diary scans, notes) need none; likewise
 * devices whose files are all context: context has no time of day, so there is nothing to sync.
 */
export function getDevicesWithClock(basis: SessionViewBasis, deviceViews: readonly DeviceView[]): DeviceView[] {
  const holdsOnlyContext = (deviceId: Id) => {
    const ownSources = basis.timelineInput.sources.filter(
      (source) => source.deviceId === deviceId && !source.mainImageId,
    );
    return ownSources.length > 0 && ownSources.every((source) => source.role === "context");
  };
  return deviceViews.filter(
    (device) => device.sourceKind !== "diary" && device.sourceKind !== "note" && !holdsOnlyContext(device.id),
  );
}

/**
 * Similar open conflicts of a device as groups: the same evidence kinds and the same deviation (exact to the allowed
 * deviation) or the same suspected cause. From three files, for devices with only two files already from two.
 */
export function getConflictGroupViews(basis: SessionViewBasis): ConflictGroupView[] {
  const { sources } = basis.timelineInput;
  const groups: ConflictCase[][] = [];
  for (const source of sources) {
    const conflictCase = findConflictCase(source.id, source.deviceId, basis.resolvedTimeline.placements.get(source.id));
    if (!conflictCase) continue;
    const group = groups.find(([firstCase]) => isSameConflict(firstCase!, conflictCase));
    if (group) group.push(conflictCase);
    else groups.push([conflictCase]);
  }
  const countFilesOfDevice = (deviceId: Id) =>
    sources.filter((source) => source.deviceId === deviceId && !source.mainImageId).length;
  return groups
    .filter((cases) => cases.length >= Math.min(3, Math.max(2, countFilesOfDevice(cases[0]!.deviceId))))
    .map((cases) => getConflictGroupView(basis, cases));
}

/** A device as the view shows it, with its clock and what its files say about it. */
function getDeviceView(basis: SessionViewBasis, device: Device): DeviceView {
  const { timelineInput } = basis;
  const deviceClock = basis.resolvedTimeline.deviceClocks.get(device.id);
  const ownSources = timelineInput.sources.filter((source) => source.deviceId === device.id);
  const ownSourceIds = new Set(ownSources.map((source) => source.id));
  const ownEvidence = timelineInput.evidence.filter((evidence) => ownSourceIds.has(evidence.sourceId));
  const person = device.personId ? basis.persons.find((candidate) => candidate.id === device.personId) : undefined;
  return {
    id: device.id,
    label: device.label,
    sourceKind: findDominantSourceKind(ownSources.map((source) => source.sourceKind)),
    personId: device.personId,
    personName: getPersonNameOfDevice(basis, device),
    personShort: person ? getPersonShort(person) : "",
    isReference: device.isReference,
    offsetMs: deviceClock?.offsetMs ?? null,
    offsetBasis: deviceClock?.basis ?? "unknown",
    offsetAnchorId: deviceClock?.basis === "anchor" ? (deviceClock.viaAnchorId ?? null) : null,
    sourceCount: ownSources.length,
    hasUTCStamps: ownEvidence.some((evidence) => evidence.epochMs !== null),
    checkedCount: new Set(
      ownEvidence.filter((evidence) => evidence.evidenceKind === "checked").map((evidence) => evidence.sourceId),
    ).size,
    timestampsAreUTC: device.timestampsAreUTC,
    timeZone: device.timeZone,
    dateShiftDays: device.dateShiftDays,
    stampMeaning: device.stampMeaning,
    detectedStampMeaning: findDetectedStampMeaning(ownEvidence),
  };
}

/**
 * How the creation time of a device's recordings is read right now, from where its evidence lies in the files: at
 * the end once collecting (or the device's setting) took it for the end of recording.
 *
 * @returns `null` if none of the evidence is a creation time.
 */
function findDetectedStampMeaning(evidence: readonly TimeEvidence[]): Exclude<StampMeaning, "auto"> | null {
  const stamps = evidence.filter(
    (stamp) => stamp.evidenceKind === "metadata" && stamp.raw.startsWith("creation_time="),
  );
  if (stamps.length === 0) return null;
  return stamps.some((stamp) => stamp.atMediaMs > 0) ? "end" : "start";
}

/** The open (or stale) conflict of a file with a device, if its place has one. */
function findConflictCase(sourceId: Id, deviceId: Id | null, placement: Placement | undefined): ConflictCase | null {
  if (!deviceId || !placement || (placement.conflict.state !== "open" && placement.conflict.state !== "stale"))
    return null;
  const strongestContradiction = placement.comparison
    .filter((comparison) => comparison.enabled && comparison.verdict === "conflict")
    .sort((a, b) => Math.abs(b.differenceMs) - Math.abs(a.differenceMs))[0];
  return strongestContradiction
    ? { sourceId, deviceId, placementBasisKind: placement.basis.kind, strongestContradiction }
    : null;
}

/**
 * Whether two conflicts are alike: same device, same kinds of evidence, and the same suspected cause or the same
 * deviation (within the allowed deviation).
 */
function isSameConflict(first: ConflictCase, other: ConflictCase): boolean {
  const firstContradiction = first.strongestContradiction;
  const otherContradiction = other.strongestContradiction;
  if (
    first.deviceId !== other.deviceId ||
    first.placementBasisKind !== other.placementBasisKind ||
    firstContradiction.evidenceKind !== otherContradiction.evidenceKind
  )
    return false;
  if (firstContradiction.cause && firstContradiction.cause === otherContradiction.cause) return true;
  return (
    Math.abs(firstContradiction.differenceMs - otherContradiction.differenceMs) <=
    Math.max(firstContradiction.allowedMs, otherContradiction.allowedMs)
  );
}

/** A group of alike conflicts as the view shows it, named after its first case. */
function getConflictGroupView(basis: SessionViewBasis, cases: readonly ConflictCase[]): ConflictGroupView {
  const firstCase = cases[0]!;
  const firstContradiction = firstCase.strongestContradiction;
  return {
    key: `${firstCase.deviceId}:${firstCase.placementBasisKind}:${firstContradiction.evidenceKind}:${firstCase.sourceId}`,
    deviceId: firstCase.deviceId,
    deviceLabel: basis.deviceById.get(firstCase.deviceId)?.label ?? "",
    placementBasisKind: firstCase.placementBasisKind,
    otherEvidenceKind: firstContradiction.evidenceKind,
    sourceIds: cases.map((conflictCase) => conflictCase.sourceId),
    differenceMs: firstContradiction.differenceMs,
    severity: cases.some((conflictCase) => conflictCase.strongestContradiction.severity === "strong")
      ? "strong"
      : "clear",
    cause: cases.every((conflictCase) => conflictCase.strongestContradiction.cause === firstContradiction.cause)
      ? (firstContradiction.cause ?? null)
      : null,
  };
}
