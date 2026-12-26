/**
 * What changed in a session since its last export, for the lines below “Seitdem geändert” in the room “Ausgabe”. Two
 * kinds of change are said with what came of them, however many steps it took: the lines of a recording's transcript
 * and a device clock set by hand. Everything else stands as the steps of the change log, grouped by name. Read-only.
 */
import type { ChangeEntry, ExportRecord, ProjectStore } from "@feldspur/core";
import type { StaleExportReason } from "@feldspur/media";
import type { ChangeLogStep } from "../shared/api.ts";
import { formatStepLabel, getFieldChanges } from "../shared/changelog.ts";
import { getSessionStepsAfter } from "./changelog.ts";

/** One line below “Seitdem geändert”, with the steps it stands for. */
interface ChangeGroup {
  /** Newest first. */
  steps: ChangeLogStep[];
  staleReason: StaleExportReason;
}

/** A row before the first and after the last of its changes; null: it was not there. */
interface NetRowChange extends Pick<ChangeEntry, "before" | "after"> {
  /** The recording it belongs to, also where it came and went; null for a row that belongs to none. */
  sourceId: string | null;
}

/** This many groups of changes are named; the steps of the rest are only counted. */
const NAMED_GROUP_COUNT = 4;

/** The columns of a device that hold how far its clock is off, as set by hand. */
const CLOCK_OFFSET_COLUMNS: ReadonlySet<string> = new Set([
  "clock_offset_ms",
  "clock_offset_uncertainty_ms",
  "offset_basis",
]);

/** The column that says whether an imported transcript line was read yet: work state, not part of the transcript. */
const READ_COLUMN = "is_unread_import";

/**
 * What changed in a session since its last export: the groups with the most steps, newest first, and how many further
 * steps there are.
 *
 * @returns Empty if no step explains the change, for example because a person was renamed for the whole project.
 */
export function getChangeLogReasons(
  store: ProjectStore,
  sessionId: string,
  lastExport: ExportRecord,
): StaleExportReason[] {
  const newestExportedStepNumber = getNewestExportedStepNumber(store, lastExport);
  const changeGroups = getChangeGroups(
    store,
    sessionId,
    getSessionStepsAfter(store, sessionId, newestExportedStepNumber),
  );
  const namedGroups = new Set(
    changeGroups.toSorted((a, b) => b.steps.length - a.steps.length).slice(0, NAMED_GROUP_COUNT),
  );
  const namedSteps = new Set([...namedGroups].flatMap((group) => group.steps));
  const unnamedSteps = new Set(changeGroups.flatMap((group) => group.steps).filter((step) => !namedSteps.has(step)));
  return [
    ...changeGroups.filter((group) => namedGroups.has(group)).map((group) => group.staleReason),
    ...(unnamedSteps.size ? [{ staleReasonKind: "moreChangeLogSteps" as const, stepCount: unnamedSteps.size }] : []),
  ];
}

/** The changes as groups: one per transcript and clock, and one per name of the steps that did anything else. */
function getChangeGroups(store: ProjectStore, sessionId: string, steps: readonly ChangeLogStep[]): ChangeGroup[] {
  const reasonsByOutcomeKey = getReasonsByOutcomeKey(store, sessionId, steps);
  const stepsByOutcomeKey = new Map<string, ChangeLogStep[]>();
  const stepsByLabel = new Map<string, ChangeLogStep[]>();
  const addStep = (groups: Map<string, ChangeLogStep[]>, key: string, step: ChangeLogStep) =>
    groups.set(key, [...(groups.get(key) ?? []), step]);
  for (const step of steps) {
    const outcomeKeys = new Set(step.changes.map(getOutcomeKey));
    const isToldByOutcome = [...outcomeKeys].every((key) => key !== null && reasonsByOutcomeKey.has(key));
    // A step that did something else besides is named itself; what came of its lines and clocks is said all the same.
    if (!isToldByOutcome) addStep(stepsByLabel, formatStepLabel(step), step);
    for (const key of outcomeKeys) if (key !== null) addStep(stepsByOutcomeKey, key, step);
  }
  const outcomeGroups = [...reasonsByOutcomeKey].flatMap(([key, staleReason]): ChangeGroup[] =>
    staleReason ? [{ steps: stepsByOutcomeKey.get(key) ?? [], staleReason }] : [],
  );
  const labelGroups = [...stepsByLabel.values()].map((labelSteps): ChangeGroup => ({
    steps: labelSteps,
    staleReason: { staleReasonKind: "changeLogSteps", newestStep: labelSteps[0]!, stepCount: labelSteps.length },
  }));
  const getNewestStepNumber = (group: ChangeGroup) => group.steps[0]?.stepNumber ?? 0;
  return [...outcomeGroups, ...labelGroups].toSorted((a, b) => getNewestStepNumber(b) - getNewestStepNumber(a));
}

/** The transcripts and clocks that are said with what came of them, by the key `getOutcomeKey` gives their changes. */
function getReasonsByOutcomeKey(store: ProjectStore, sessionId: string, steps: readonly ChangeLogStep[]) {
  const reasons = new Map<string, StaleExportReason | null>();
  const lineChanges = [...getNetRowChanges(steps, "transcript_lines").values()];
  for (const source of store.listSources(sessionId)) {
    const changesOfSource = lineChanges.filter((lineChange) => lineChange.sourceId === source.id);
    if (changesOfSource.length)
      reasons.set(`transcript_lines ${source.id}`, getTranscriptReason(source.label, changesOfSource));
  }
  const deviceChanges = getNetRowChanges(steps, "devices");
  for (const device of store.listDevices(sessionId)) {
    const deviceChange = deviceChanges.get(device.id);
    if (!deviceChange) continue;
    const beforeOffsetMs = getManualOffsetMs(deviceChange.before);
    const nowOffsetMs = getManualOffsetMs(deviceChange.after);
    if (beforeOffsetMs === null || nowOffsetMs === null) continue;
    reasons.set(
      `devices ${device.id}`,
      beforeOffsetMs === nowOffsetMs
        ? null
        : { staleReasonKind: "deviceClockChanged", deviceLabel: device.label, beforeOffsetMs, nowOffsetMs },
    );
  }
  return reasons;
}

/** What became of every row of a table, whatever happened to it in between. */
function getNetRowChanges(steps: readonly ChangeLogStep[], table: string): Map<string, NetRowChange> {
  const netRowChanges = new Map<string, NetRowChange>();
  // Oldest first, within a step as recorded.
  for (const rowChange of steps.toReversed().flatMap((step) => step.changes)) {
    if (rowChange.table !== table) continue;
    const earlierChange = netRowChanges.get(rowChange.rowKey);
    netRowChanges.set(rowChange.rowKey, {
      before: earlierChange ? earlierChange.before : rowChange.before,
      after: rowChange.after,
      sourceId: getSourceId(rowChange),
    });
  }
  return netRowChanges;
}

/** The recording a changed row belongs to; null for a row that belongs to none. */
function getSourceId(change: ChangeEntry): string | null {
  const sourceId = (change.after ?? change.before)?.source_id;
  return typeof sourceId === "string" ? sourceId : null;
}

/** Lines of the transcript of one recording that are new, reworded or moved, and gone; null: none in the end. */
function getTranscriptReason(sourceLabel: string, lineChanges: readonly NetRowChange[]): StaleExportReason | null {
  const addedLineCount = lineChanges.filter(({ before, after }) => !before && after).length;
  const removedLineCount = lineChanges.filter(({ before, after }) => before && !after).length;
  const changedLineCount = lineChanges.filter(
    ({ before, after }) =>
      before &&
      after &&
      Object.keys(after).some((column) => column !== READ_COLUMN && before[column] !== after[column]),
  ).length;
  if (addedLineCount + changedLineCount + removedLineCount === 0) return null;
  return { staleReasonKind: "transcriptLinesChanged", sourceLabel, addedLineCount, changedLineCount, removedLineCount };
}

/** The offset of a clock set by hand; null for any other clock, whose offset the row does not tell. */
function getManualOffsetMs(deviceRow: Record<string, unknown> | null): number | null {
  return deviceRow?.offset_basis === "manual" && !deviceRow.is_reference ? Number(deviceRow.clock_offset_ms) : null;
}

/** Which transcript or clock a change belongs to; null for a change to anything else. */
function getOutcomeKey(change: ChangeEntry): string | null {
  if (change.table === "transcript_lines") return `transcript_lines ${getSourceId(change)}`;
  return isClockOffsetChange(change) ? `devices ${change.rowKey}` : null;
}

/** A change that touches nothing of a device but how far its clock is off. */
function isClockOffsetChange(change: ChangeEntry) {
  return (
    change.table === "devices" &&
    change.op === "update" &&
    getFieldChanges(change).every(({ field }) => CLOCK_OFFSET_COLUMNS.has(field))
  );
}

/**
 * The newest step of the change log that is in an export. Its record says so since v0.6.0; an older one says only when
 * it ended and how long it took.
 */
function getNewestExportedStepNumber(store: ProjectStore, lastExport: ExportRecord): number {
  if (lastExport.newestExportedStepNumber !== null) return lastExport.newestExportedStepNumber;
  // Exported is the state from the start; steps from during the export are not in it.
  const exportStartedAt = Temporal.Instant.from(lastExport.exportedAt).subtract({
    milliseconds: lastExport.tookDurationMs ?? 0,
  });
  const newestStepBefore = store.history
    .getLoggedStepTimes()
    .findLast(({ at }) => Temporal.Instant.compare(at, exportStartedAt) < 0);
  return newestStepBefore?.stepNumber ?? 0;
}
