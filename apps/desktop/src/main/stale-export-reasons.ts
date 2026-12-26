/**
 * What changed in a session since its last export, for the lines below “Seitdem geändert” in the room “Ausgabe”. Every
 * line says what came of the changes, however many steps it took, and none names a step: the lines of a recording's
 * transcript, a device clock set by hand, the anchors that set a device clock, and the rows of every other part of the
 * session (`CHANGED_SESSION_PART_TABLE`). Read-only.
 */
import type { ChangeEntry, ExportRecord, ProjectStore } from "@feldspur/core";
import { CHANGED_SESSION_PART_TABLE, type ChangedSessionPart, type StaleExportReason } from "@feldspur/media";
import type { ChangeLogStep } from "../shared/api.ts";
import { getSessionStepsAfter } from "./changelog.ts";

/** One line below “Seitdem geändert”, with the steps it stands for. */
interface ChangeGroup {
  /** Newest first. */
  steps: ChangeLogStep[];
  staleReason: StaleExportReason;
}

/** A row before the first and after the last of its changes; null: it was not there. */
type NetRowChange = Pick<ChangeEntry, "table" | "rowKey" | "before" | "after">;

/** How many rows are new, differ and are gone in the end. */
interface NetRowCounts {
  addedRowCount: number;
  changedRowCount: number;
  removedRowCount: number;
}

/** What the session holds now, as far as the changes are told with it. */
interface SessionRows {
  /** Short label by id of every file. */
  sourceLabelById: ReadonlyMap<string, string>;
  /** The device of every file that has one, by the file's id. */
  deviceIdBySourceId: ReadonlyMap<string, string>;
  /** Name by id of every device whose clock is set against the reference clock. */
  syncedDeviceLabelById: ReadonlyMap<string, string>;
  /** Name by id of every device. */
  deviceLabelById: ReadonlyMap<string, string>;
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

/** The part of a session by the table that holds it. */
const SESSION_PART_BY_TABLE: ReadonlyMap<string, ChangedSessionPart> = new Map(
  Object.entries(CHANGED_SESSION_PART_TABLE).map(([sessionPart, table]) => [table, sessionPart as ChangedSessionPart]),
);

/** The key of the group for changes to a table that no part of a session stands for. */
const UNNAMED_CHANGE_KEY = "unnamed";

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
    getSessionRows(store, sessionId),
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

/**
 * The changes as groups, newest first: one per transcript, per device clock and per other part of the session. A
 * group whose rows are in the end as they were says nothing and is left out.
 */
function getChangeGroups(sessionRows: SessionRows, steps: readonly ChangeLogStep[]): ChangeGroup[] {
  const netRowChanges = getNetRowChanges(steps);
  const addedOrRemovedSourceIds = new Set(
    netRowChanges
      .filter(({ table, before, after }) => table === "sources" && !(before && after))
      .map(({ rowKey }) => rowKey),
  );
  const getKeys = (change: Pick<ChangeEntry, "table" | "rowKey" | "before" | "after">) =>
    getOutcomeKeys(change, sessionRows, addedOrRemovedSourceIds);
  const stepsByOutcomeKey = groupByOutcomeKey(
    steps.flatMap((step) =>
      [...new Set(step.changes.flatMap(getKeys))].map((outcomeKey) => [outcomeKey, step] as const),
    ),
  );
  const netRowChangesByOutcomeKey = groupByOutcomeKey(
    netRowChanges.flatMap((netRowChange) =>
      getKeys(netRowChange).map((outcomeKey) => [outcomeKey, netRowChange] as const),
    ),
  );
  const changeGroups = [...stepsByOutcomeKey].flatMap(([outcomeKey, stepsOfKey]): ChangeGroup[] => {
    const staleReason = getOutcomeReason(outcomeKey, netRowChangesByOutcomeKey.get(outcomeKey) ?? [], sessionRows);
    return staleReason ? [{ steps: stepsOfKey, staleReason }] : [];
  });
  const getNewestStepNumber = (group: ChangeGroup) => group.steps[0]?.stepNumber ?? 0;
  return changeGroups.toSorted((a, b) => getNewestStepNumber(b) - getNewestStepNumber(a));
}

/** Collects what stands under the same key of `getOutcomeKeys`, in the order given. */
function groupByOutcomeKey<Grouped>(keyedValues: readonly (readonly [string, Grouped])[]): Map<string, Grouped[]> {
  const valuesByOutcomeKey = new Map<string, Grouped[]>();
  for (const [outcomeKey, value] of keyedValues)
    valuesByOutcomeKey.set(outcomeKey, [...(valuesByOutcomeKey.get(outcomeKey) ?? []), value]);
  return valuesByOutcomeKey;
}

/** The files and devices of the session as they are now. */
function getSessionRows(store: ProjectStore, sessionId: string): SessionRows {
  const sources = store.listSources(sessionId);
  const devices = store.listDevices(sessionId);
  return {
    sourceLabelById: new Map(sources.map((source) => [source.id, source.label])),
    deviceIdBySourceId: new Map(sources.flatMap((source) => (source.deviceId ? [[source.id, source.deviceId]] : []))),
    syncedDeviceLabelById: new Map(
      devices.filter((device) => !device.isReference).map((device) => [device.id, device.label]),
    ),
    deviceLabelById: new Map(devices.map((device) => [device.id, device.label])),
  };
}

/**
 * Which lines below “Seitdem geändert” a change belongs to, as keys: `transcript <source id>`, `clock <device id>`
 * (set by hand), `anchors <device id>` (one per device clock an anchor sets), `part <ChangedSessionPart>`, or
 * `UNNAMED_CHANGE_KEY`. Empty for a row that came or went with its file, which “Dateien dazugekommen” tells.
 *
 * @param addedOrRemovedSourceIds The files that are new or gone since the export.
 */
function getOutcomeKeys(
  change: Pick<ChangeEntry, "table" | "rowKey" | "before" | "after">,
  sessionRows: SessionRows,
  addedOrRemovedSourceIds: ReadonlySet<string>,
): string[] {
  const { table, rowKey } = change;
  const sourceId = getSourceId(change);
  if (table === "transcript_lines") return [`transcript ${sourceId}`];
  if (table === "sources" ? addedOrRemovedSourceIds.has(rowKey) : sourceId && addedOrRemovedSourceIds.has(sourceId))
    return [];
  if (table === "devices" && sessionRows.syncedDeviceLabelById.has(rowKey)) {
    const changedColumns = getChangedColumns(change);
    const isClockSetAnew = changedColumns.some((column) => CLOCK_OFFSET_COLUMNS.has(column));
    const isChangedOtherwise = changedColumns.some((column) => !CLOCK_OFFSET_COLUMNS.has(column));
    // Both where a clock was set and the device renamed; a device that is new or gone has no changed column.
    if (isClockSetAnew) return isChangedOtherwise ? [`clock ${rowKey}`, "part devices"] : [`clock ${rowKey}`];
  }
  if (table === "sync_anchors") {
    const syncedDeviceIds = getSyncedDeviceIds(change, sessionRows);
    if (syncedDeviceIds.length) return syncedDeviceIds.map((deviceId) => `anchors ${deviceId}`);
  }
  const sessionPart = SESSION_PART_BY_TABLE.get(table);
  return [sessionPart ? `part ${sessionPart}` : UNNAMED_CHANGE_KEY];
}

/** The line for the rows of one key of `getOutcomeKeys`, as they came out; null: in the end nothing differs. */
function getOutcomeReason(
  outcomeKey: string,
  netRowChanges: readonly NetRowChange[],
  sessionRows: SessionRows,
): StaleExportReason | null {
  const [keyKind, keyedId = ""] = outcomeKey.split(" ");
  if (keyKind === "clock") return getClockReason(sessionRows.deviceLabelById.get(keyedId) ?? "", netRowChanges[0]);
  const netRowCounts = countNetRowChanges(netRowChanges);
  const { addedRowCount, changedRowCount, removedRowCount } = netRowCounts;
  if (addedRowCount + changedRowCount + removedRowCount === 0) return null;
  if (keyKind === "transcript")
    return {
      staleReasonKind: "transcriptLinesChanged",
      sourceLabel: sessionRows.sourceLabelById.get(keyedId) ?? "",
      addedLineCount: addedRowCount,
      changedLineCount: changedRowCount,
      removedLineCount: removedRowCount,
    };
  if (keyKind === "anchors")
    return {
      staleReasonKind: "deviceClockAnchorsChanged",
      deviceLabel: sessionRows.deviceLabelById.get(keyedId) ?? "",
      addedAnchorCount: addedRowCount,
      changedAnchorCount: changedRowCount,
      removedAnchorCount: removedRowCount,
    };
  if (keyKind === "part")
    return { staleReasonKind: "sessionPartChanged", sessionPart: keyedId as ChangedSessionPart, ...netRowCounts };
  return { staleReasonKind: "contentChanged" };
}

/**
 * How far a device clock is off by hand now and was; null where that is the same in the end.
 *
 * @param deviceChange The row of the device before and after; `undefined`: nothing of it differs in the end.
 */
function getClockReason(deviceLabel: string, deviceChange: NetRowChange | undefined): StaleExportReason | null {
  const beforeOffsetMs = getManualOffsetMs(deviceChange?.before ?? null);
  const nowOffsetMs = getManualOffsetMs(deviceChange?.after ?? null);
  if (beforeOffsetMs === nowOffsetMs) return null;
  return { staleReasonKind: "deviceClockChanged", deviceLabel, beforeOffsetMs, nowOffsetMs };
}

/** The devices whose clock an anchor sets: those of its two recordings, without the reference clock. */
function getSyncedDeviceIds(change: Pick<ChangeEntry, "before" | "after">, sessionRows: SessionRows): string[] {
  const anchorRow = change.after ?? change.before;
  const deviceIds = [anchorRow?.a_source_id, anchorRow?.b_source_id].flatMap((sourceId) => {
    const deviceId = typeof sourceId === "string" ? sessionRows.deviceIdBySourceId.get(sourceId) : undefined;
    return deviceId !== undefined && sessionRows.syncedDeviceLabelById.has(deviceId) ? [deviceId] : [];
  });
  return [...new Set(deviceIds)];
}

/** How many of the rows are new, differ and are gone; work state alone (`READ_COLUMN`) is no difference. */
function countNetRowChanges(netRowChanges: readonly NetRowChange[]): NetRowCounts {
  return {
    addedRowCount: netRowChanges.filter(({ before, after }) => !before && after).length,
    changedRowCount: netRowChanges.filter(({ before, after }) =>
      getChangedColumns({ before, after }).some((column) => column !== READ_COLUMN),
    ).length,
    removedRowCount: netRowChanges.filter(({ before, after }) => before && !after).length,
  };
}

/** What became of every row, whatever happened to it in between; a row that came and went again is left out. */
function getNetRowChanges(steps: readonly ChangeLogStep[]): NetRowChange[] {
  const netRowChangeByRow = new Map<string, NetRowChange>();
  // Oldest first, within a step as recorded.
  for (const rowChange of steps.toReversed().flatMap((step) => step.changes)) {
    const rowId = `${rowChange.table} ${rowChange.rowKey}`;
    const earlierChange = netRowChangeByRow.get(rowId);
    netRowChangeByRow.set(rowId, {
      table: rowChange.table,
      rowKey: rowChange.rowKey,
      before: earlierChange ? earlierChange.before : rowChange.before,
      after: rowChange.after,
    });
  }
  return [...netRowChangeByRow.values()].filter(({ before, after }) => before || after);
}

/** The file a changed row belongs to; null for a row that belongs to none. */
function getSourceId(change: Pick<ChangeEntry, "before" | "after">): string | null {
  const sourceId = (change.after ?? change.before)?.source_id;
  return typeof sourceId === "string" ? sourceId : null;
}

/** The offset of a clock set by hand; null for any other clock, whose offset the row does not tell. */
function getManualOffsetMs(deviceRow: Record<string, unknown> | null): number | null {
  return deviceRow?.offset_basis === "manual" && !deviceRow.is_reference ? Number(deviceRow.clock_offset_ms) : null;
}

/** The columns of a row that differ before and after; none for a row that is new or gone. */
function getChangedColumns({ before, after }: Pick<ChangeEntry, "before" | "after">): string[] {
  if (!before || !after) return [];
  return Object.keys(after).filter((column) => before[column] !== after[column]);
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
