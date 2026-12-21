/**
 * The points only the researcher can decide on the time axis (“Zu entscheiden”): contradictions between time evidence,
 * files without a time, uncertain positions. One source for the list, “Nächster Punkt”, the number on the tab and the
 * list “Offen” of the session. Pure functions over the session's view (after v0.5 `inspector/status.ts`).
 */
import type { ConflictGroupView, DeviceView, SessionView, SourceView } from "../../../../shared/api.ts";
import type { DecisionPointFilter } from "./decisionsTaskSearch.ts";

/**
 * The kinds of points, each with whether it waits for the researcher (`isOpen`): those count on the tab and are what
 * “Nächster Punkt” steps through.
 */
const DECISION_POINT_KINDS = {
  /** Time evidence of a file names different times, or did so anew since a decision; also several files as a group. */
  conflict: { isOpen: true },
  /** A file without a time of day. */
  untimed: { isOpen: true },
  /** A file whose place is uncertain for a reason no clock settles: the researcher looks and confirms it. */
  uncertain: { isOpen: true },
  /** Files that lie uncertain until their device's clock is synced: the task “Uhren” settles them, so they do not count. */
  waitsForClock: { isOpen: false },
  /** A file whose place the researcher decided or confirmed; kept to look at and to take back. */
  decided: { isOpen: false },
} as const satisfies Record<string, { isOpen: boolean }>;

/** A kind of point: the keys of `DECISION_POINT_KINDS`. */
export type DecisionPointKind = keyof typeof DECISION_POINT_KINDS;

/**
 * A point of the task “Zu entscheiden”. `id` is what the address names as the decision point shown (`?source=`): the id of the
 * point's file, for a group that of its first file; for `waitsForClock`, which cannot be opened, the device's id.
 */
export type DecisionPoint =
  | {
      kind: "conflict";
      id: string;
      /** The file the point opens: the only one, or the first of the group. */
      source: SourceView;
      /** Similar conflicts of several files of one device, decided together; `null` for a single file. */
      group: ConflictGroupView | null;
      /** All files of the point: one, or those of the group that still wait. */
      sources: readonly SourceView[];
      /** How far the times lie apart, without sign: the list sorts by it. */
      distanceMs: number;
    }
  | { kind: "untimed"; id: string; source: SourceView }
  | { kind: "uncertain"; id: string; source: SourceView }
  | { kind: "waitsForClock"; id: string; device: DeviceView; sources: readonly SourceView[] }
  | { kind: "decided"; id: string; source: SourceView };

/** A point that is about one file and can be opened in the address. */
export type FileDecisionPoint = Exclude<DecisionPoint, { kind: "waitsForClock" }>;

/** Whether the time evidence of a file contradicts each other and waits for a decision (first time or anew). */
const hasOpenConflict = (source: SourceView): boolean =>
  source.conflict.state === "open" || source.conflict.state === "stale";

/** Files the task is about at all: diary scans belong to the task “Tagebuch”, further images follow their page. */
const isDecidable = (source: SourceView): boolean => source.kind !== "diary" && !source.partOf;

/**
 * The device whose unsynced clock keeps a file's place uncertain: the place follows the device's clock, and that clock
 * has neither an offset nor is it the reference. `null` when the file's uncertainty has another reason.
 */
function findUnsyncedDeviceOf(source: SourceView, sessionView: SessionView): DeviceView | null {
  if (source.placementClock !== "device") return null;
  const device = sessionView.devices.find((candidate) => candidate.id === source.deviceId);
  return device && !device.isReference && device.offsetMs === null ? device : null;
}

function getConflictPoints(sources: readonly SourceView[], sessionView: SessionView): DecisionPoint[] {
  const conflictSources = sources.filter(hasOpenConflict);
  const pointBySourceId = new Map<string, DecisionPoint>();
  // A group is one point while at least two of its files wait; the point opens the first of them.
  for (const group of sessionView.conflictGroups) {
    const groupSources = conflictSources.filter((source) => group.sourceIds.includes(source.id));
    const first = groupSources[0];
    if (!first || groupSources.length < 2) continue;
    const point: DecisionPoint = {
      kind: "conflict",
      id: first.id,
      source: first,
      group,
      sources: groupSources,
      distanceMs: Math.abs(group.differenceMs),
    };
    for (const source of groupSources) pointBySourceId.set(source.id, point);
  }
  const points = new Set<DecisionPoint>();
  for (const source of conflictSources) {
    points.add(
      pointBySourceId.get(source.id) ?? {
        kind: "conflict",
        id: source.id,
        source,
        group: null,
        sources: [source],
        distanceMs: Math.abs(source.conflict.worstDifferenceMs),
      },
    );
  }
  // “Größter Abstand zuerst”; equal distances by short label, so the order never flickers.
  return [...points].toSorted(
    (a, b) =>
      (b.kind === "conflict" ? b.distanceMs : 0) - (a.kind === "conflict" ? a.distanceMs : 0) || compareByLabel(a, b),
  );
}

const LABEL_ORDER = new Intl.Collator(undefined, { numeric: true });

function compareByLabel(a: DecisionPoint, b: DecisionPoint): number {
  const getLabel = (point: DecisionPoint) => (point.kind === "waitsForClock" ? point.device.label : point.source.label);
  return LABEL_ORDER.compare(getLabel(a), getLabel(b));
}

function getWaitingPoints(sources: readonly SourceView[], sessionView: SessionView): DecisionPoint[] {
  const sourcesByDevice = new Map<DeviceView, SourceView[]>();
  for (const source of sources) {
    if (source.status !== "check" || hasOpenConflict(source)) continue;
    const device = findUnsyncedDeviceOf(source, sessionView);
    if (!device) continue;
    sourcesByDevice.set(device, [...(sourcesByDevice.get(device) ?? []), source]);
  }
  return [...sourcesByDevice].map(([device, deviceSources]) => ({
    kind: "waitsForClock",
    id: device.id,
    device,
    sources: deviceSources,
  }));
}

/**
 * Every point of the task “Zu entscheiden” in the order of its list: contradictions with the largest distance first
 * (“Größter Abstand zuerst”), then files without a time, then uncertain positions by time, then what waits for a clock,
 * and last what is decided, the latest decision first.
 *
 * @returns All points, open and not; `filterDecisionPoints` picks what a filter shows, `isOpenDecisionPoint` what
 *   counts.
 */
export function getDecisionPoints(sessionView: SessionView): DecisionPoint[] {
  const sources = sessionView.sources.filter(isDecidable);
  const untimedPoints: DecisionPoint[] = sources
    .filter((source) => source.status === "unplaced")
    .map((source) => ({ kind: "untimed", id: source.id, source }));
  const uncertainPoints: DecisionPoint[] = sources
    .filter(
      (source) =>
        source.status === "check" &&
        !hasOpenConflict(source) &&
        source.startPlainDateTimeMs !== null &&
        !findUnsyncedDeviceOf(source, sessionView),
    )
    .toSorted((a, b) => (a.startPlainDateTimeMs ?? 0) - (b.startPlainDateTimeMs ?? 0))
    .map((source) => ({ kind: "uncertain", id: source.id, source }));
  const decidedPoints: DecisionPoint[] = sources
    .filter((source) => source.decision !== null && !hasOpenConflict(source))
    .toSorted((first, second) => (second.decision?.at ?? "").localeCompare(first.decision?.at ?? ""))
    .map((source) => ({ kind: "decided", id: source.id, source }));
  return [
    ...getConflictPoints(sources, sessionView),
    ...untimedPoints.toSorted(compareByLabel),
    ...uncertainPoints,
    ...getWaitingPoints(sources, sessionView),
    ...decidedPoints,
  ];
}

/** A point with a sidebar of its own (`ConflictInspector`): a contradiction, or a decision with its reason. */
// union: picks two of the kinds of `DECISION_POINT_KINDS`
export type InspectedDecisionPoint = Extract<DecisionPoint, { kind: "conflict" | "decided" }>;

/**
 * Whether the room shows the sidebar of a contradiction (`ConflictInspector`) for the decision point shown, in place of the
 * sidebar of the file: for a contradiction and for a decision, which it shows with its reason. A file without a time
 * and an uncertain place are settled in their rows; their file keeps its usual sidebar.
 */
export const hasConflictInspector = (point: FileDecisionPoint): point is InspectedDecisionPoint =>
  point.kind === "conflict" || point.kind === "decided";

/**
 * The point the sidebar of a contradiction shows for a selected file, while the task “Zu entscheiden” is open.
 *
 * @returns `null` when the file has no such point: it then keeps the sidebar of a file.
 */
export function findInspectedDecisionPoint(sessionView: SessionView, sourceId: string): InspectedDecisionPoint | null {
  const point = findDecisionPointOfFile(getDecisionPoints(sessionView), sourceId);
  return point && hasConflictInspector(point) ? point : null;
}

/** Whether a point waits for the researcher: a contradiction, a file without a time, an uncertain position. */
export const isOpenDecisionPoint = (point: DecisionPoint): point is FileDecisionPoint =>
  DECISION_POINT_KINDS[point.kind].isOpen;

/**
 * The number of points still to decide (“Punkte, die nur du entscheiden kannst”), as the tab of the task “Zu
 * entscheiden”, its tooltip and the filter “Alle” show it. A group of similar contradictions counts once; what waits
 * for a clock does not count, the task “Uhren” counts it.
 *
 * @returns How many points of the session wait for a decision; 0 when none does.
 */
export function countOpenDecisionPoints(sessionView: SessionView): number {
  return getDecisionPoints(sessionView).filter(isOpenDecisionPoint).length;
}

/** How many decisions and confirmations the session holds (“5 Punkte entschieden”, filter “Entschieden”). */
export function countDecidedDecisionPoints(sessionView: SessionView): number {
  return getDecisionPoints(sessionView).filter((point) => point.kind === "decided").length;
}

/**
 * The point a file belongs to: its own, or the group it is part of. A decided file that is opened shows its decision.
 *
 * @returns `null` when the file is no point (its place is certain and nothing was decided).
 */
export function findDecisionPointOfFile(points: readonly DecisionPoint[], sourceId: string): FileDecisionPoint | null {
  for (const point of points) {
    if (point.kind === "waitsForClock") continue;
    if (point.id === sourceId) return point;
    if (point.kind === "conflict" && point.sources.some((source) => source.id === sourceId)) return point;
  }
  return null;
}

/** The directions “Nächster Punkt” walks in; the value is the step in the list of open decision points. */
const DECISION_POINT_STEPS = {
  /** The open decision point after the current one (“Nächster Punkt”, N). */
  next: 1,
  /** The open decision point before the current one (Shift N). */
  previous: -1,
} as const satisfies Record<string, number>;
/** A direction of “Nächster Punkt”: `"next"` or `"previous"`. */
export type DecisionPointStep = keyof typeof DECISION_POINT_STEPS;

/**
 * The next or previous open decision point from the one shown, all the way round, as “Nächster Punkt” (N, Shift N)
 * walks. Without the decision point shown among them it starts at the first, or for `"previous"` at the last.
 *
 * @param currentSourceId The file the address names (`?source=`); `null` when none is selected.
 * @returns `null` when no decision point is open.
 */
export function findAdjacentOpenDecisionPoint(
  points: readonly DecisionPoint[],
  currentSourceId: string | null,
  step: DecisionPointStep,
): FileDecisionPoint | null {
  const openDecisionPoints = points.filter(isOpenDecisionPoint);
  if (openDecisionPoints.length === 0) return null;
  const currentPoint = currentSourceId === null ? null : findDecisionPointOfFile(openDecisionPoints, currentSourceId);
  const currentIndex = currentPoint ? openDecisionPoints.indexOf(currentPoint) : -1;
  if (currentIndex < 0) return (step === "next" ? openDecisionPoints[0] : openDecisionPoints.at(-1)) ?? null;
  return (
    openDecisionPoints[
      (currentIndex + DECISION_POINT_STEPS[step] + openDecisionPoints.length) % openDecisionPoints.length
    ] ?? null
  );
}

/**
 * The ids of the open decision points after a given one, all the way round, without itself: settled before a decision is
 * stored, so that afterwards the selection moves on in the order the researcher saw (`findFirstOpenDecisionPoint`).
 */
export function getOpenDecisionPointIdsAfter(points: readonly DecisionPoint[], pointId: string): string[] {
  const ids = points.filter(isOpenDecisionPoint).map((point) => point.id);
  const ownIndex = ids.indexOf(pointId);
  const ordered = ownIndex < 0 ? ids : [...ids.slice(ownIndex + 1), ...ids.slice(0, ownIndex)];
  return ordered.filter((id) => id !== pointId);
}

/**
 * The first of `orderedPointIds` that is still open in the points of the new view: where the selection goes after a
 * decision.
 *
 * @returns `null` when none of them waits any more.
 */
export function findFirstOpenDecisionPoint(
  orderedPointIds: readonly string[],
  points: readonly DecisionPoint[],
): FileDecisionPoint | null {
  const openDecisionPoints = points.filter(isOpenDecisionPoint);
  for (const pointId of orderedPointIds) {
    const point = findDecisionPointOfFile(openDecisionPoints, pointId);
    if (point) return point;
  }
  return null;
}

/**
 * The points a filter of the list shows. Without a filter (“Alle”): everything not yet decided, also what waits for a
 * clock; “Entschieden” shows the decisions, every other filter the open decision points of its kind.
 *
 * @param filter The filter from the address (`?filter=`); `undefined` for “Alle”.
 */
export function filterDecisionPoints(
  points: readonly DecisionPoint[],
  filter: DecisionPointFilter | undefined,
): DecisionPoint[] {
  if (filter === undefined) return points.filter((point) => point.kind !== "decided");
  return points.filter((point) => point.kind === filter);
}
