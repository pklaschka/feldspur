/**
 * The change log (= „Änderungsprotokoll“) for the UI and as CSV. Without Electron, so it can be tested directly.
 *
 * - For the UI (`getChangeLogSteps`, the part “Änderungsprotokoll” of “Projekt und Datensatz”): page by page, each step
 *   with the sessions it concerns, narrowed to one session and to a search if asked.
 * - For the list of backups (`getBackupChangeSummaries`): which steps each backup holds that the one before it does not.
 * - As CSV: one row per changed field, like the companion log (= „Begleitprotokoll“) with semicolons and a BOM, so that
 *   Excel and LibreOffice read umlauts correctly. Two users: “Änderungsprotokoll speichern” (save change log) for the
 *   whole project (`ipc/project.ts`) and the file `…_Aenderungsprotokoll.csv` in a session's export folder
 *   (`session-export.ts`).
 *
 * Both use the German names of `apps/desktop/src/shared/changelog.ts`; the UI writes its own in its language. The
 * search therefore finds the German names of areas, fields and kinds of change, and the labels steps were recorded
 * with, which are stored in German.
 */
import type { BackupInfo, ChangeEntry, ChangeStep, History, ProjectStore } from "@feldspur/core";
import { formatShortOriginalPath } from "@feldspur/media";
import { formatExcelCsv } from "@feldspur/media/csv";
import type { BackupChangeSummary, ChangeLogRequest, ChangeLogStep } from "../../shared/api/index.ts";
import {
  formatDecision,
  formatFieldLabel,
  formatStepLabel,
  formatTableLabel,
  formatValue,
  getFieldChanges,
  OP_LABEL,
} from "../../shared/changelog.ts";

/** Sessions per source id; a source moved to another session belongs to both. */
type SessionIdsBySource = Map<string, Set<string>>;

/** The field with the path of an original (`sources`). */
const ORIGINAL_PATH_FIELD = "original_path";

/** Steps read from the log per query while the whole log is collected for a CSV file. */
const STEPS_PER_QUERY = 500;

/** Column heads of the CSV file; German like every export of Feldspur. */
const CSV_HEADER = ["Zeit (UTC)", "Schritt", "Aktion", "Bereich", "Art", "Zeile", "Feld", "vorher", "nachher"];

/** Columns that name a source; a row with one belongs to that source's session. */
const SOURCE_COLUMNS = ["source_id", "a_source_id", "b_source_id"] as const;

/** Steps read from the log per round while a page is filled with steps that match. */
const STEPS_PER_ROUND = 200;

/** Change log of the whole project, oldest steps first, with everything as the project file has it. */
export function formatChangeLogCsv(history: History): string {
  return formatExcelCsv([CSV_HEADER, ...toChangeLogRows(getAllSteps(history))]);
}

/**
 * A page of the change log for the UI, newest steps first, each with the sessions it concerns.
 *
 * What it costs: one query for every logged change to a source (to know their sessions, also of deleted ones), then
 * the log page by page until `limit` steps match. Without a filter that is one round. A session or a search that
 * matches rarely reads, in the worst case, the whole log once per page, with every logged row parsed from JSON.
 * Measured (16.12.2026) with 5,000 steps and 30,000 logged rows: 13 ms for a page without filter or for one session,
 * 420 ms for a search that matches nothing. Should logs grow ten times beyond that, the search text and the sessions
 * of a step belong into the log itself, as columns written with the step, with SQLite's full text search on top.
 *
 * @param request Page, session and search; see `ChangeLogRequest`.
 */
export function getChangeLogSteps(store: ProjectStore, request: ChangeLogRequest): ChangeLogStep[] {
  const sessionIdsBySource = getSessionIdsBySource(
    store.history.getLoggedChanges("sources"),
    store
      .listSessions()
      .flatMap((session) => store.listSources(session.id).map((source) => [source.id, session.id] as const)),
  );
  const query = request.query?.trim().toLocaleLowerCase();
  const matchingSteps: ChangeLogStep[] = [];
  for (let before = request.before; matchingSteps.length < request.limit;) {
    const steps = store.history.getChangeLog({ limit: STEPS_PER_ROUND, before });
    for (const step of steps) {
      const sessionIds = new Set(
        step.changes.flatMap((change) => [...getChangeSessionIds(change, sessionIdsBySource)]),
      );
      if (request.sessionId && !sessionIds.has(request.sessionId)) continue;
      if (query && !getStepSearchText(step).includes(query)) continue;
      matchingSteps.push({ ...step, sessionIds: [...sessionIds] });
      if (matchingSteps.length === request.limit) break;
    }
    if (steps.length < STEPS_PER_ROUND) break;
    before = steps.at(-1)!.stepNumber;
  }
  return matchingSteps;
}

/**
 * The steps that concern a session after a step, newest first (“Seitdem geändert” in the room “Ausgabe”).
 *
 * @param stepNumber Number of the last step that does not count; 0 for all steps.
 */
export function getSessionStepsAfter(store: ProjectStore, sessionId: string, stepNumber: number): ChangeLogStep[] {
  const sessionSteps: ChangeLogStep[] = [];
  for (let before: number | undefined; ;) {
    const steps = getChangeLogSteps(store, { limit: STEPS_PER_ROUND, sessionId, before });
    sessionSteps.push(...steps.filter((step) => step.stepNumber > stepNumber));
    if (steps.length < STEPS_PER_ROUND || steps.at(-1)!.stepNumber <= stepNumber) return sessionSteps;
    before = steps.at(-1)!.stepNumber;
  }
}

/**
 * The column “Letzte Änderungen in diesem Stand” of the backups, in their order: per backup, the steps of the open
 * project's change log between the next older backup and it, and the newest of them.
 *
 * Read by time from the open project, not from the backup files: opening every backup (ten automatic ones and any
 * number made by hand, each the size of the project) would cost far more than the list is worth. What it costs instead:
 * one query over all log rows without parsing any (`getLoggedStepTimes`), and one small query per backup for its newest
 * step.
 * Measured (16.12.2026) with 5,000 steps, 30,000 logged rows and 15 backups: 70 ms, paid each time the list opens.
 * Two limits of reading by time: a backup's time comes from its file name, to the second, so a step in the same second
 * as the backup may be counted with the next one; and for a backup that is not from this project's history (a file
 * copied into the folder by hand), the steps are those of this project around that time.
 *
 * @param backups Newest first, as `getBackups` lists them.
 */
export function getBackupChangeSummaries(history: History, backups: readonly BackupInfo[]): BackupChangeSummary[] {
  const getEpochMs = (iso: string) => Temporal.Instant.from(iso).epochMilliseconds;
  const steps = history
    .getLoggedStepTimes()
    .map((stepTime) => ({ stepNumber: stepTime.stepNumber, epochMs: getEpochMs(stepTime.at) }));
  /** The numbers of the steps that began at or before a moment, oldest first. */
  const getStepNumbersUntil = (iso: string) => {
    const untilEpochMs = getEpochMs(iso);
    return steps.filter((step) => step.epochMs <= untilEpochMs).map((step) => step.stepNumber);
  };
  return backups.map((backup, index) => {
    const heldStepNumbers = getStepNumbersUntil(backup.createdAt);
    const olderBackup = backups[index + 1];
    const newestStepNumber = heldStepNumbers.at(-1);
    return {
      stepCount: olderBackup ? heldStepNumbers.length - getStepNumbersUntil(olderBackup.createdAt).length : null,
      newestStep:
        newestStepNumber === undefined
          ? null
          : (history.getChangeLog({ before: newestStepNumber + 1, limit: 1 })[0] ?? null),
    };
  });
}

/** Change log of a session for its export folder; it does not name the folders of the computer (`hideComputerPath`). */
export function formatSessionChangeLogCsv(
  history: History,
  sessionId: string,
  sourceIds: Iterable<string> = [],
): string {
  return formatExcelCsv([
    CSV_HEADER,
    ...toChangeLogRows(filterSessionSteps(getAllSteps(history), sessionId, sourceIds), hideComputerPath),
  ]);
}

/** A value for a file that leaves the computer: of the path of an original only the last folder and the file name. */
function hideComputerPath(field: string, value: unknown): unknown {
  return field === ORIGINAL_PATH_FIELD && typeof value === "string" ? formatShortOriginalPath(value) : value;
}

/**
 * Steps as table rows (columns as in `CSV_HEADER`); a change without a changed field gets a row without a field.
 *
 * @param formatFieldValue Changes a value for the reader of the file; without it values stay as they are stored.
 */
function toChangeLogRows(
  steps: ChangeStep[],
  formatFieldValue: (field: string, value: unknown) => unknown = (_field, value) => value,
): unknown[][] {
  const rows: unknown[][] = [];
  // Oldest first: that is how one reads a log.
  for (const step of steps.toReversed()) {
    for (const rowChange of step.changes) {
      const fields = getFieldChanges(rowChange);
      const base = [
        step.at,
        step.stepNumber,
        formatStepLabel(step),
        formatTableLabel(rowChange.table),
        OP_LABEL[rowChange.op],
        rowChange.rowKey,
      ];
      if (!fields.length) rows.push([...base, "", "", ""]);
      // Decisions in readable form instead of JSON (the raw value is in the project file).
      const getShownValue = (field: string, value: unknown) =>
        field === "decision" && value !== null ? formatDecision(value) : formatFieldValue(field, value);
      for (const fieldChange of fields)
        rows.push([
          ...base,
          fieldChange.field,
          getShownValue(fieldChange.field, fieldChange.before),
          getShownValue(fieldChange.field, fieldChange.after),
        ]);
    }
  }
  return rows;
}

/** All steps of the log, newest first. */
function getAllSteps(history: History): ChangeStep[] {
  const steps: ChangeStep[] = [];
  for (let before: number | undefined; ;) {
    const page = history.getChangeLog({ limit: STEPS_PER_QUERY, before });
    if (!page.length) break;
    steps.push(...page);
    before = page.at(-1)!.stepNumber;
  }
  return steps;
}

/**
 * Only the changes that concern a session (issue #204): the session itself, everything with its session_id and
 * everything on its sources (including ones deleted since). Project-wide things such as persons stay out, so that a
 * session's export folder reveals nothing about other sessions.
 */
function filterSessionSteps(steps: ChangeStep[], sessionId: string, sourceIds: Iterable<string> = []): ChangeStep[] {
  const sessionIdsBySource = getSessionIdsBySource(
    steps.flatMap((step) => step.changes),
    [...sourceIds].map((sourceId) => [sourceId, sessionId] as const),
  );
  const concernsSession = (change: ChangeEntry) => getChangeSessionIds(change, sessionIdsBySource).has(sessionId);
  return steps
    .map((step) => ({ ...step, changes: step.changes.filter(concernsSession) }))
    .filter((step) => step.changes.length > 0);
}

/**
 * Which sessions the sources belonged to, as far as the given changes to sources say: also sources deleted since, and
 * both sessions of a source that moved.
 *
 * @param sourceChanges Logged changes; only those to the table `sources` count.
 * @param knownSourceSessions Sources whose session is known from elsewhere, as `[sourceId, sessionId]`.
 */
function getSessionIdsBySource(
  sourceChanges: Iterable<ChangeEntry>,
  knownSourceSessions: Iterable<readonly [string, string]> = [],
): SessionIdsBySource {
  const sessionIdsBySource: SessionIdsBySource = new Map();
  const addSessionId = (sourceId: string, sessionId: unknown) => {
    if (typeof sessionId !== "string") return;
    sessionIdsBySource.set(sourceId, (sessionIdsBySource.get(sourceId) ?? new Set()).add(sessionId));
  };
  for (const change of sourceChanges) {
    if (change.table !== "sources") continue;
    addSessionId(change.rowKey, change.before?.session_id);
    addSessionId(change.rowKey, change.after?.session_id);
  }
  for (const [sourceId, sessionId] of knownSourceSessions) addSessionId(sourceId, sessionId);
  return sessionIdsBySource;
}

/** The sessions a change concerns: the session itself, a row with its `session_id`, or a row on one of its sources. */
function getChangeSessionIds(change: ChangeEntry, sessionIdsBySource: SessionIdsBySource): Set<string> {
  if (change.table === "sessions") return new Set([change.rowKey]);
  const sessionIds = new Set<string>();
  const sessionId = getColumnValue(change, "session_id");
  if (typeof sessionId === "string") sessionIds.add(sessionId);
  for (const column of SOURCE_COLUMNS)
    for (const id of sessionIdsBySource.get(String(getColumnValue(change, column))) ?? []) sessionIds.add(id);
  return sessionIds;
}

/** The value of a column in a logged row: after the change, or before it if the row was deleted. */
function getColumnValue(change: ChangeEntry, column: string) {
  return change.after?.[column] ?? change.before?.[column];
}

/** Everything of a step a search looks at, in the words the UI shows: label, areas, kinds, fields, values. */
function getStepSearchText(step: ChangeStep): string {
  const texts = [formatStepLabel(step)];
  for (const change of step.changes) {
    texts.push(formatTableLabel(change.table), OP_LABEL[change.op]);
    for (const field of getFieldChanges(change))
      texts.push(
        formatFieldLabel(field.field),
        formatValue(field.before, Infinity, field.field),
        formatValue(field.after, Infinity, field.field),
      );
  }
  return texts.join("\n").toLocaleLowerCase();
}
