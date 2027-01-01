/**
 * What changed in a session since its last export, for the lines below “Seitdem geändert” in the room “Ausgabe”. Every
 * line says what came of the changes, however many steps it took, and none names a step: the lines of a recording's
 * transcript, a device clock set by hand, the anchors that set a device clock, a detail of files like their volume, and
 * the rows of every other part of the session (`CHANGED_SESSION_PART_TABLE`). Working notes at files are left out: no
 * export holds them. Read-only.
 */
import type { ChangeEntry, ExportRecord, ProjectStore } from "@feldspur/core";
import {
  CHANGED_FILE_DETAIL_COLUMNS,
  CHANGED_SESSION_PART_TABLE,
  type ChangedFileDetail,
  type ChangedSessionPart,
  type StaleExportReason,
} from "@feldspur/media";
import type { ChangeLogStep } from "../../shared/api/index.ts";
import { getSessionStepsAfter } from "../project/index.ts";

/** What a line below “Seitdem geändert” is about. */
type ChangeSubject =
  /** The transcript of a recording. */
  | { subjectKind: "transcript"; sourceId: string; sourceLabel: string }
  /** The clock of a device, set by hand. */
  | { subjectKind: "manualDeviceClock"; deviceId: string; deviceLabel: string }
  /** The anchors that set the clock of a device. */
  | { subjectKind: "deviceClockAnchors"; deviceId: string; deviceLabel: string }
  /** One detail of the files, whichever of them it changed for. */
  | { subjectKind: "fileDetail"; fileDetail: ChangedFileDetail }
  /** Every other part of the session, whichever of its rows changed. */
  | { subjectKind: "sessionPart"; sessionPart: ChangedSessionPart }
  /** What no part of a session stands for. */
  | { subjectKind: "unnamed" };

/** A changed row, before and after; null: it was not there. */
type RowChange = Pick<ChangeEntry, "table" | "rowKey" | "before" | "after">;

/** What was changed about one subject. */
interface SubjectChanges {
  changeSubject: ChangeSubject;
  /** The steps that changed it, newest first. */
  steps: Set<ChangeLogStep>;
  /** Its rows before the first and after the last of these steps (`getNetRowChanges`). */
  netRowChanges: RowChange[];
}

/** One line below “Seitdem geändert”, with the steps it stands for. */
interface ChangeGroup {
  /** Newest first. */
  steps: ChangeLogStep[];
  staleReason: StaleExportReason;
}

/** How many rows are new, differ and are gone in the end. */
interface NetRowChangeCounts {
  addedRowCount: number;
  changedRowCount: number;
  removedRowCount: number;
}

/** The names and devices of what the session holds now, by id. */
interface SessionLabelLookups {
  /** Short label by id of every file. */
  sourceLabelById: ReadonlyMap<string, string>;
  /** The device of every file that has one, by the file's id. */
  deviceIdBySourceId: ReadonlyMap<string, string>;
  /** Name by id of every device whose clock is set against the reference clock. */
  syncedDeviceLabelById: ReadonlyMap<string, string>;
}

/**
 * This many groups of changes are named; the steps of the rest are only counted. A single group beyond them is named as
 * well: its line takes no more room than the count.
 */
const NAMED_GROUP_COUNT = 4;

/** The columns of a device that hold how far its clock is off, as set by hand. */
const CLOCK_OFFSET_COLUMNS: ReadonlySet<string> = new Set([
  "clock_offset_ms",
  "clock_offset_uncertainty_ms",
  "offset_basis",
]);

/** The column that says whether an imported transcript line was read yet: work state, not part of the transcript. */
const READ_COLUMN = "is_unread_import";

/** The detail of a file by the column that holds it. */
const FILE_DETAIL_BY_COLUMN: ReadonlyMap<string, ChangedFileDetail> = new Map(
  Object.entries(CHANGED_FILE_DETAIL_COLUMNS).flatMap(([fileDetail, columns]) =>
    columns.map((column) => [column, fileDetail as ChangedFileDetail] as const),
  ),
);

/** The working notes at files: they are in no export, so a change to them makes none outdated. */
const WORKING_NOTE_TABLE = "source_notes";

/** The part of a session by the table that holds it. */
const SESSION_PART_BY_TABLE: ReadonlyMap<string, ChangedSessionPart> = new Map(
  Object.entries(CHANGED_SESSION_PART_TABLE).map(([sessionPart, table]) => [table, sessionPart as ChangedSessionPart]),
);

/**
 * What changed in a session since its last export: the groups with the most steps, newest first, and how many further
 * steps there are (`NAMED_GROUP_COUNT`).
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
    getSessionLabelLookups(store, sessionId),
    getSessionStepsAfter(store, sessionId, newestExportedStepNumber),
  );
  const namedGroupCount = changeGroups.length === NAMED_GROUP_COUNT + 1 ? changeGroups.length : NAMED_GROUP_COUNT;
  const namedGroups = new Set(
    changeGroups.toSorted((a, b) => b.steps.length - a.steps.length).slice(0, namedGroupCount),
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
function getChangeGroups(sessionLabelLookups: SessionLabelLookups, steps: readonly ChangeLogStep[]): ChangeGroup[] {
  const changeGroups = groupByChangeSubject(sessionLabelLookups, steps).flatMap((subjectChanges): ChangeGroup[] => {
    const staleReason = getStaleReason(subjectChanges, sessionLabelLookups);
    return staleReason ? [{ steps: [...subjectChanges.steps], staleReason }] : [];
  });
  const getNewestStepNumber = (group: ChangeGroup) => group.steps[0]?.stepNumber ?? 0;
  return changeGroups.toSorted((a, b) => getNewestStepNumber(b) - getNewestStepNumber(a));
}

/** Collects the steps and the changed rows under each subject they belong to. */
function groupByChangeSubject(
  sessionLabelLookups: SessionLabelLookups,
  steps: readonly ChangeLogStep[],
): SubjectChanges[] {
  const netRowChanges = getNetRowChanges(steps);
  const addedOrRemovedSourceIds = getAddedOrRemovedSourceIds(netRowChanges);
  const getSubjectsOf = (rowChange: RowChange) =>
    getChangeSubjects(rowChange, sessionLabelLookups, addedOrRemovedSourceIds);
  const changesBySubjectKey = new Map<string, SubjectChanges>();
  for (const step of steps)
    for (const changeSubject of step.changes.flatMap(getSubjectsOf)) {
      const subjectKey = getChangeSubjectKey(changeSubject);
      const subjectChanges = changesBySubjectKey.get(subjectKey);
      if (subjectChanges) subjectChanges.steps.add(step);
      else changesBySubjectKey.set(subjectKey, { changeSubject, steps: new Set([step]), netRowChanges: [] });
    }
  for (const netRowChange of netRowChanges)
    for (const changeSubject of getSubjectsOf(netRowChange))
      changesBySubjectKey.get(getChangeSubjectKey(changeSubject))?.netRowChanges.push(netRowChange);
  return [...changesBySubjectKey.values()];
}

/**
 * The files that are new in the session or gone from it since the export, also those that moved here from another
 * session or away to one: their row stays, only its session differs (`ProjectStore.rehomeSource`).
 */
function getAddedOrRemovedSourceIds(netRowChanges: readonly RowChange[]): Set<string> {
  return new Set(
    netRowChanges
      .filter(({ table, before, after }) => table === "sources" && before?.session_id !== after?.session_id)
      .map(({ rowKey }) => rowKey),
  );
}

/** One text per subject, the same for the same subject, to look it up by. */
function getChangeSubjectKey(changeSubject: ChangeSubject): string {
  switch (changeSubject.subjectKind) {
    case "transcript":
      return `${changeSubject.subjectKind} ${changeSubject.sourceId}`;
    case "manualDeviceClock":
    case "deviceClockAnchors":
      return `${changeSubject.subjectKind} ${changeSubject.deviceId}`;
    case "fileDetail":
      return `${changeSubject.subjectKind} ${changeSubject.fileDetail}`;
    case "sessionPart":
      return `${changeSubject.subjectKind} ${changeSubject.sessionPart}`;
    case "unnamed":
      return changeSubject.subjectKind;
  }
}

/** The names of the files and devices of the session as they are now. */
function getSessionLabelLookups(store: ProjectStore, sessionId: string): SessionLabelLookups {
  const sources = store.listSources(sessionId);
  const devices = store.listDevices(sessionId);
  return {
    sourceLabelById: new Map(sources.map((source) => [source.id, source.label])),
    deviceIdBySourceId: new Map(sources.flatMap((source) => (source.deviceId ? [[source.id, source.deviceId]] : []))),
    syncedDeviceLabelById: new Map(
      devices.filter((device) => !device.isReference).map((device) => [device.id, device.label]),
    ),
  };
}

/**
 * What a changed row says something about, each a line below “Seitdem geändert”. Empty for a row that came or went with
 * its file, which “Dateien dazugekommen” tells; only the transcript of a new file has a line of its own. Empty for a
 * working note, too.
 *
 * @param addedOrRemovedSourceIds The files that are new or gone since the export.
 */
function getChangeSubjects(
  rowChange: RowChange,
  sessionLabelLookups: SessionLabelLookups,
  addedOrRemovedSourceIds: ReadonlySet<string>,
): ChangeSubject[] {
  const { table, rowKey } = rowChange;
  if (table === WORKING_NOTE_TABLE) return [];
  const sourceId = table === "sources" ? rowKey : getSourceId(rowChange);
  if (table === "transcript_lines") return getTranscriptSubjects(sourceId, sessionLabelLookups);
  if (sourceId !== null && addedOrRemovedSourceIds.has(sourceId)) return [];
  if (table === "devices") return getDeviceSubjects(rowChange, sessionLabelLookups);
  if (table === "sources") return getFileSubjects(rowChange, sessionLabelLookups);
  if (table === "sync_anchors") return getAnchorSubjects(rowChange, sessionLabelLookups);
  const sessionPart = SESSION_PART_BY_TABLE.get(table);
  return [sessionPart ? { subjectKind: "sessionPart", sessionPart } : { subjectKind: "unnamed" }];
}

/** The transcript of a recording; empty for a recording that is not in the session any more. */
function getTranscriptSubjects(sourceId: string | null, { sourceLabelById }: SessionLabelLookups): ChangeSubject[] {
  if (sourceId === null) return [];
  const sourceLabel = sourceLabelById.get(sourceId);
  return sourceLabel === undefined ? [] : [{ subjectKind: "transcript", sourceId, sourceLabel }];
}

/**
 * The details of a file that changed; the files as such where none of them has a name, or the file left the session.
 */
function getFileSubjects(fileChange: RowChange, { sourceLabelById }: SessionLabelLookups): ChangeSubject[] {
  const fileDetails = new Set(
    getChangedColumns(fileChange).flatMap((column) => FILE_DETAIL_BY_COLUMN.get(column) ?? []),
  );
  // Another kind of file mostly comes with another device (`setSourceKind`): that is one change, not two.
  if (fileDetails.has("sourceKind")) fileDetails.delete("device");
  if (!fileDetails.size || !sourceLabelById.has(fileChange.rowKey))
    return [{ subjectKind: "sessionPart", sessionPart: "files" }];
  return [...fileDetails].map((fileDetail) => ({ subjectKind: "fileDetail", fileDetail }));
}

/**
 * The clock of a device where it was set by hand, and the devices of the session where anything else of it changed;
 * both where one step set the clock and renamed the device. A device that is new or gone counts among the devices.
 */
function getDeviceSubjects(deviceChange: RowChange, { syncedDeviceLabelById }: SessionLabelLookups): ChangeSubject[] {
  const deviceId = deviceChange.rowKey;
  const deviceLabel = syncedDeviceLabelById.get(deviceId);
  const devicesSubject: ChangeSubject = { subjectKind: "sessionPart", sessionPart: "devices" };
  const changedColumns = getChangedColumns(deviceChange);
  const isClockSetAnew = changedColumns.some((column) => CLOCK_OFFSET_COLUMNS.has(column));
  if (deviceLabel === undefined || !isClockSetAnew) return [devicesSubject];
  const clockSubject: ChangeSubject = { subjectKind: "manualDeviceClock", deviceId, deviceLabel };
  const isChangedOtherwise = changedColumns.some((column) => !CLOCK_OFFSET_COLUMNS.has(column));
  return isChangedOtherwise ? [clockSubject, devicesSubject] : [clockSubject];
}

/**
 * The device clocks an anchor sets: those of its two recordings, without the reference clock. The anchors of the
 * session as a whole if it sets none of them, for example because its recordings are no longer in the session.
 */
function getAnchorSubjects(
  anchorChange: RowChange,
  { deviceIdBySourceId, syncedDeviceLabelById }: SessionLabelLookups,
): ChangeSubject[] {
  const anchorRow = anchorChange.after ?? anchorChange.before;
  const deviceIds = [anchorRow?.a_source_id, anchorRow?.b_source_id].flatMap((sourceId) => {
    const deviceId = typeof sourceId === "string" ? deviceIdBySourceId.get(sourceId) : undefined;
    return deviceId === undefined ? [] : [deviceId];
  });
  // Once per device: an anchor between two recordings of the same device is still one anchor.
  const deviceClockSubjects = [...new Set(deviceIds)].flatMap((deviceId): ChangeSubject[] => {
    const deviceLabel = syncedDeviceLabelById.get(deviceId);
    return deviceLabel === undefined ? [] : [{ subjectKind: "deviceClockAnchors", deviceId, deviceLabel }];
  });
  return deviceClockSubjects.length > 0
    ? deviceClockSubjects
    : [{ subjectKind: "sessionPart", sessionPart: "anchors" }];
}

/** The line for what was changed about one subject, as it came out; null: in the end nothing differs. */
function getStaleReason(
  { changeSubject, netRowChanges }: SubjectChanges,
  { sourceLabelById }: SessionLabelLookups,
): StaleExportReason | null {
  if (changeSubject.subjectKind === "manualDeviceClock")
    return getManualDeviceClockReason(changeSubject.deviceLabel, netRowChanges[0]);
  const { addedRowCount, changedRowCount, removedRowCount } = countNetRowChanges(netRowChanges);
  if (addedRowCount + changedRowCount + removedRowCount === 0) return null;
  switch (changeSubject.subjectKind) {
    case "transcript":
      return {
        staleReasonKind: "transcriptLinesChanged",
        sourceLabel: changeSubject.sourceLabel,
        addedLineCount: addedRowCount,
        changedLineCount: changedRowCount,
        removedLineCount: removedRowCount,
      };
    case "deviceClockAnchors":
      return {
        staleReasonKind: "deviceClockAnchorsChanged",
        deviceLabel: changeSubject.deviceLabel,
        addedAnchorCount: addedRowCount,
        changedAnchorCount: changedRowCount,
        removedAnchorCount: removedRowCount,
      };
    case "fileDetail": {
      const changedSourceIds = new Set(netRowChanges.map(({ rowKey }) => rowKey));
      return {
        staleReasonKind: "fileDetailChanged",
        fileDetail: changeSubject.fileDetail,
        // In the order of the session, not of the changes.
        sourceLabels: [...sourceLabelById].flatMap(([id, label]) => (changedSourceIds.has(id) ? [label] : [])),
      };
    }
    case "sessionPart":
      return {
        staleReasonKind: "sessionPartChanged",
        sessionPart: changeSubject.sessionPart,
        addedItemCount: addedRowCount,
        changedItemCount: changedRowCount,
        removedItemCount: removedRowCount,
      };
    case "unnamed":
      return { staleReasonKind: "contentChanged" };
  }
}

/**
 * How far a device clock is off by hand now and was; null where that is the same in the end.
 *
 * @param deviceChange The row of the device before and after; `undefined`: nothing of it differs in the end.
 */
function getManualDeviceClockReason(
  deviceLabel: string,
  deviceChange: RowChange | undefined,
): StaleExportReason | null {
  const beforeOffsetMs = getManualOffsetMs(deviceChange?.before ?? null);
  const nowOffsetMs = getManualOffsetMs(deviceChange?.after ?? null);
  if (beforeOffsetMs === nowOffsetMs) return null;
  return { staleReasonKind: "deviceClockChanged", deviceLabel, beforeOffsetMs, nowOffsetMs };
}

/** How many of the rows are new, differ and are gone; work state alone (`READ_COLUMN`) is no difference. */
function countNetRowChanges(netRowChanges: readonly RowChange[]): NetRowChangeCounts {
  return {
    addedRowCount: netRowChanges.filter(({ before, after }) => !before && after).length,
    changedRowCount: netRowChanges.filter(({ before, after }) =>
      getChangedColumns({ before, after }).some((column) => column !== READ_COLUMN),
    ).length,
    removedRowCount: netRowChanges.filter(({ before, after }) => before && !after).length,
  };
}

/**
 * Every row before the first and after the last of its changes, whatever happened to it in between. A row that came and
 * went again is left out.
 */
function getNetRowChanges(steps: readonly ChangeLogStep[]): RowChange[] {
  const netRowChangeByRow = new Map<string, RowChange>();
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
function getSourceId(change: Pick<RowChange, "before" | "after">): string | null {
  const sourceId = (change.after ?? change.before)?.source_id;
  return typeof sourceId === "string" ? sourceId : null;
}

/** The offset of a clock set by hand; null for any other clock, whose offset the row does not tell. */
function getManualOffsetMs(deviceRow: Record<string, unknown> | null): number | null {
  return deviceRow?.offset_basis === "manual" && !deviceRow.is_reference ? Number(deviceRow.clock_offset_ms) : null;
}

/** The columns of a row that differ before and after; none for a row that is new or gone. */
function getChangedColumns({ before, after }: Pick<RowChange, "before" | "after">): string[] {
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
