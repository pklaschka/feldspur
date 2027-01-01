/**
 * Access to a .feldspur project file (an SQLite file).
 *
 * Runs only in the Electron main process or in Node, never in the renderer.
 * All input is validated with the Zod schemas from model.ts before it
 * is stored.
 *
 * The file is opened in `apps/desktop/src/main/project-lifecycle/project-lifecycle.ts`. From there the main process modules
 * (`apps/desktop/src/main/*.ts`, `ipc/`) and `packages/media` (collecting, audio analysis, export) pass the
 * `ProjectStore` on and call its methods. The methods are kept plain (create, read, change, delete per table); the
 * domain rules live with the callers, the tables in `packages/core/src/db/schema.ts`.
 *
 * Undo: the methods record no steps themselves. The caller does that with `history.record`
 * (`packages/core/src/db/history.ts`); whatever is written around it clears the history (except caches).
 */
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import Database from "better-sqlite3";
import { and, asc, desc, eq, inArray, or, sql } from "drizzle-orm";
import type { z } from "zod";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import {
  AudioAnalysis,
  ExportRecord,
  Device,
  DiaryEntry,
  FieldSession,
  Person,
  ScanPage,
  Source,
  SourceNote,
  EpisodeEdit,
  SyncAnchor,
  TimeEvidence,
  TranscriptLine,
  type Id,
  type SourceKind,
} from "../model.ts";
import { isSessionDateUnknown, type ResolveInput } from "../resolve.ts";
import { FILE_FORMAT, getNextBackupPath, rotateBackups, SCHEMA_VERSION, vacuumInto } from "./backup.ts";
import { History } from "./history.ts";
import { MIGRATIONS } from "./migrations.ts";
import * as schema from "./schema.ts";
import { getNowIso, type PlainDateTimeMs } from "../time.ts";
import { defineErrors, type ErrorsOf, defineMissingError, defineOutsideError, defineStateError } from "../errors.ts";

export { FILE_FORMAT, SCHEMA_VERSION };

/** Options when opening or creating a project file. */
export interface OpenOptions {
  /**
   * Path to a better_sqlite3.node for another runtime. Electron needs
   * its own build (different ABI) than Node, in which the tests run.
   */
  nativeBinding?: string;
  /**
   * Before upgrading an older project file (migration), create a backup in the backup folder. If it cannot be created,
   * the file is not touched and opening fails.
   */
  backupBeforeMigration?: boolean;
}

// Input: like the Zod schema before defaults are applied; the id may be missing and is then assigned.
type In<T extends z.ZodType> = z.input<T>;
type WithOptionalId<T> = Omit<T, "id"> & { id?: Id };

const E = defineErrors("core/db", {
  projectExists: defineStateError<{ path: string }>(),
  schemaTooNew: defineOutsideError<{ found: number; supported: number }>(),
  migrationBackupFailed: defineOutsideError<{ reason: string }>(),
  backupWouldReplaceProject: defineStateError(),
  notFound: defineMissingError<{ what: string; id: string }>(),
});
/** Errors from this module; their texts are in `apps/desktop/src/renderer/errors/texts/`. */
export type DbErrors = ErrorsOf<typeof E>;

/** The schema version whose migration added `sessions.is_date_unknown`; older files get the value computed. */
const SESSION_DATE_UNKNOWN_SCHEMA_VERSION = 38;

/** Short label per kind of source: letter and number of digits of the running number (V-01, F-001). */
const LABEL_PREFIX: Record<SourceKind, { prefix: string; digits: number }> = {
  video: { prefix: "V", digits: 2 },
  audio: { prefix: "A", digits: 2 },
  photo: { prefix: "F", digits: 3 },
  diary: { prefix: "T", digits: 2 },
  note: { prefix: "N", digits: 2 },
  gps: { prefix: "G", digits: 2 },
  other: { prefix: "X", digits: 2 },
};

/**
 * An open project file. There is one instance per project; create via `ProjectStore.create` or `ProjectStore.open`,
 * `close()` at the end.
 */
export class ProjectStore {
  /** Drizzle access to the tables from schema.ts. */
  readonly db: BetterSQLite3Database<typeof schema>;
  /** Undo/redo for actions that go through `history.record`. */
  readonly history: History;
  private constructor(
    private readonly sqlite: Database.Database,
    readonly path: string,
  ) {
    this.db = drizzle(sqlite, { schema });
    this.history = new History(sqlite);
  }

  /** Create a new project file. Fails if the file already is a project. */
  static create(path: string, options: { projectName: string } & OpenOptions): ProjectStore {
    const store = ProjectStore.open(path, options);
    if (store.getMeta("project_name") !== undefined) {
      store.close();
      throw E.projectExists({ path });
    }
    store.setMeta("project_name", options.projectName);
    store.setMeta("created_at", getNowIso());
    return store;
  }

  /** Open a project file and migrate it to the current state if needed. `:memory:` for tests. */
  static open(path: string, options: OpenOptions = {}): ProjectStore {
    const sqlite = new Database(path, options.nativeBinding ? { nativeBinding: options.nativeBinding } : {});
    try {
      updateSchema(sqlite, path, options, (previousSchemaVersion) => {
        if (previousSchemaVersion < SESSION_DATE_UNKNOWN_SCHEMA_VERSION)
          new ProjectStore(sqlite, path).fillSessionDateUnknown();
      });
    } catch (error) {
      // Otherwise the file would stay open, and on Windows locked, with nobody holding it.
      sqlite.close();
      throw error;
    }
    const store = new ProjectStore(sqlite, path);
    if (store.getMeta("format") === undefined) store.setMeta("format", FILE_FORMAT);
    return store;
  }

  /**
   * Computes for every session of a file from before migration 38 whether its date is unknown
   * (`FieldSession.isDateUnknown`): that takes the whole time resolution, so SQL cannot do it.
   */
  private fillSessionDateUnknown(): void {
    for (const session of this.listSessions())
      if (isSessionDateUnknown(this.loadResolveInput(session.id)))
        this.updateSession(session.id, { isDateUnknown: true });
  }

  close(): void {
    this.sqlite.close();
  }

  /** Write a complete copy of the project file to `dest` (also while it is open). */
  backupTo(dest: string): void {
    if (resolve(dest) === resolve(this.path)) throw E.backupWouldReplaceProject();
    vacuumInto(this.sqlite, dest);
  }

  /**
   * Number of changes since opening (only counts up); that is how the app knows whether there is something new to back
   * up.
   */
  changeCount(): number {
    return (this.sqlite.prepare("SELECT total_changes() AS n").get() as { n: number }).n;
  }

  /** Run several changes all or nothing. */
  transaction<T>(work: () => T): T {
    return this.sqlite.transaction(work)();
  }

  /**
   * Read a detail of the project file (table `project_meta`): `project_name`, `format`, `created_at`, after “Als Kopie
   * öffnen” (open as copy) also `restored_from` and `restored_at`.
   */
  getMeta(key: string): string | undefined {
    return this.db.select().from(schema.projectMeta).where(eq(schema.projectMeta.key, key)).get()?.value;
  }

  setMeta(key: string, value: string): void {
    this.db
      .insert(schema.projectMeta)
      .values({ key, value })
      .onConflictDoUpdate({ target: schema.projectMeta.key, set: { value } })
      .run();
  }

  // ── Sessions ─────────────────────────────────────────────────────────────

  addSession(input: WithOptionalId<In<typeof FieldSession>>): FieldSession {
    const session = FieldSession.parse({ ...input, id: input.id ?? randomUUID() });
    this.db.insert(schema.sessions).values(session).run();
    return session;
  }

  /** All sessions by date; those of the same day in the order they were created. */
  listSessions(): FieldSession[] {
    return this.db
      .select()
      .from(schema.sessions)
      .orderBy(asc(schema.sessions.date), sql`rowid`)
      .all()
      .map((row) => FieldSession.parse(row));
  }

  getSession(id: Id): FieldSession {
    const session = this.db.select().from(schema.sessions).where(eq(schema.sessions.id, id)).get();
    if (!session) throw E.notFound({ what: "session", id });
    return FieldSession.parse(session);
  }

  updateSession(id: Id, patch: Partial<Omit<FieldSession, "id">>): FieldSession {
    const next = FieldSession.parse({ ...this.getSession(id), ...patch, id });
    this.db.update(schema.sessions).set(next).where(eq(schema.sessions.id, id)).run();
    return next;
  }

  /**
   * Remove a session with everything that belongs to it from the project (original files and earlier exports stay
   * untouched). The dependent rows are deleted explicitly before the session, not via foreign key: that way every
   * deletion is its own statement in the history, and undo brings everything back.
   */
  deleteSession(id: Id): void {
    this.getSession(id);
    this.transaction(() => {
      const sourceIds = this.db
        .select({ id: schema.sources.id })
        .from(schema.sources)
        .where(eq(schema.sources.sessionId, id))
        .all()
        .map((row) => row.id);
      if (sourceIds.length) {
        for (const table of [
          schema.evidence,
          schema.transcriptLines,
          schema.sourceNotes,
          schema.episodeEdits,
          schema.audioAnalysis,
          schema.scanPages,
          schema.scanPageCounts,
        ])
          this.db.delete(table).where(inArray(table.sourceId, sourceIds)).run();
        this.db
          .delete(schema.anchors)
          .where(or(inArray(schema.anchors.aSourceId, sourceIds), inArray(schema.anchors.bSourceId, sourceIds)))
          .run();
      }
      this.db.delete(schema.anchors).where(eq(schema.anchors.sessionId, id)).run();
      this.db.delete(schema.diaryEntries).where(eq(schema.diaryEntries.sessionId, id)).run();
      this.db.delete(schema.sources).where(eq(schema.sources.sessionId, id)).run();
      this.db.delete(schema.devices).where(eq(schema.devices.sessionId, id)).run();
      this.db.delete(schema.exportRecords).where(eq(schema.exportRecords.sessionId, id)).run();
      this.db.delete(schema.sessionPersons).where(eq(schema.sessionPersons.sessionId, id)).run();
      this.db.delete(schema.sessions).where(eq(schema.sessions.id, id)).run();
    });
  }

  // ── Personen ─────────────────────────────────────────────────────────────

  addPerson(input: WithOptionalId<In<typeof Person>>): Person {
    const person = Person.parse({ ...input, id: input.id ?? randomUUID() });
    this.db.insert(schema.persons).values(person).run();
    return person;
  }

  getPerson(id: Id): Person {
    const row = this.db.select().from(schema.persons).where(eq(schema.persons.id, id)).get();
    if (!row) throw E.notFound({ what: "person", id });
    return Person.parse(row);
  }

  updatePerson(id: Id, patch: Partial<Omit<Person, "id">>): Person {
    const next = Person.parse({ ...this.getPerson(id), ...patch });
    this.db.update(schema.persons).set(next).where(eq(schema.persons.id, id)).run();
    return next;
  }

  /** Removes a person; the devices the person carried stay and belong to nobody. */
  deletePerson(id: Id): void {
    this.getPerson(id);
    this.transaction(() => {
      // Written out although the schema would do it (`ON DELETE SET NULL`, `CASCADE`): so the history logs it in this
      // order.
      this.db.update(schema.devices).set({ personId: null }).where(eq(schema.devices.personId, id)).run();
      this.db.delete(schema.sessionPersons).where(eq(schema.sessionPersons.personId, id)).run();
      this.db.delete(schema.persons).where(eq(schema.persons.id, id)).run();
    });
  }

  /**
   * Ids of the sessions at which each person was present (= „Forschende im Feld“), by person id; absent persons are
   * missing.
   */
  getPresentSessionIdsByPerson(): Map<Id, Id[]> {
    const presence = new Map<Id, Id[]>();
    for (const row of this.db.select().from(schema.sessionPersons).all())
      presence.set(row.personId, [...(presence.get(row.personId) ?? []), row.sessionId]);
    return presence;
  }

  /**
   * Notes that a person was present at a session (= „Forschende im Feld“), or takes that back.
   *
   * @param present `true` adds the person to the session, `false` removes them; either is a no-op if already so.
   */
  setPersonPresent(sessionId: Id, personId: Id, present: boolean): void {
    this.getSession(sessionId);
    this.getPerson(personId);
    const pair = and(eq(schema.sessionPersons.sessionId, sessionId), eq(schema.sessionPersons.personId, personId));
    if (!present) return void this.db.delete(schema.sessionPersons).where(pair).run();
    this.db.insert(schema.sessionPersons).values({ sessionId, personId }).onConflictDoNothing().run();
  }

  listPersons(): Person[] {
    return this.db
      .select()
      .from(schema.persons)
      .all()
      .map((row) => Person.parse(row));
  }

  // ── Devices ──────────────────────────────────────────────────────────────

  addDevice(input: WithOptionalId<In<typeof Device>>): Device {
    const device = Device.parse({ ...input, id: input.id ?? randomUUID() });
    this.transaction(() => {
      // Exactly one reference clock per session: the previous one loses the status.
      if (device.isReference) this.clearReference(device.sessionId);
      this.db.insert(schema.devices).values(device).run();
    });
    return device;
  }

  listDevices(sessionId: Id): Device[] {
    return this.db
      .select()
      .from(schema.devices)
      .where(eq(schema.devices.sessionId, sessionId))
      .all()
      .map((row) => Device.parse(row));
  }

  getDevice(id: Id): Device {
    const device = this.db.select().from(schema.devices).where(eq(schema.devices.id, id)).get();
    if (!device) throw E.notFound({ what: "device", id });
    return Device.parse(device);
  }

  updateDevice(id: Id, patch: Partial<Omit<Device, "id" | "sessionId">>): Device {
    const next = Device.parse({ ...this.getDevice(id), ...patch });
    this.transaction(() => {
      if (next.isReference) this.clearReference(next.sessionId);
      this.db.update(schema.devices).set(next).where(eq(schema.devices.id, id)).run();
    });
    return next;
  }

  /** Make this device the reference clock. All others lose the status. */
  setReferenceDevice(id: Id): Device {
    return this.updateDevice(id, {
      isReference: true,
      clockOffsetMs: 0,
      clockOffsetUncertaintyMs: 0,
      offsetBasis: "reference",
    });
  }

  /** Demote the session's previous reference clock; its offset then counts as unknown. */
  private clearReference(sessionId: Id): void {
    this.db
      .update(schema.devices)
      .set({ isReference: false, offsetBasis: "unknown" })
      .where(and(eq(schema.devices.sessionId, sessionId), eq(schema.devices.isReference, true)))
      .run();
  }

  // ── Sources ──────────────────────────────────────────────────────────────

  /** Next free short label in the session: V-03, F-012 … */
  nextLabel(sessionId: Id, sourceKind: SourceKind): string {
    const { prefix, digits } = LABEL_PREFIX[sourceKind];
    const used = this.db
      .select({ label: schema.sources.label })
      .from(schema.sources)
      .where(eq(schema.sources.sessionId, sessionId))
      .all()
      .map((row) => row.label)
      .filter((label) => label.startsWith(`${prefix}-`))
      .map((label) => Number(label.slice(prefix.length + 1)))
      .filter(Number.isFinite);
    const nextNumber = (used.length ? Math.max(...used) : 0) + 1;
    return `${prefix}-${String(nextNumber).padStart(digits, "0")}`;
  }

  /** Create a source. Without details it gets the next free short label and the import time “now”. */
  addSource(
    input: WithOptionalId<Omit<In<typeof Source>, "label" | "importedAt">> & { label?: string; importedAt?: string },
  ): Source {
    const source = Source.parse({
      ...input,
      id: input.id ?? randomUUID(),
      label: input.label ?? this.nextLabel(input.sessionId, input.sourceKind),
      importedAt: input.importedAt ?? getNowIso(),
    });
    this.db.insert(schema.sources).values(source).run();
    return source;
  }

  /** Look for the same file (same checksum) in the session, so it is not collected twice. */
  findSourceBySha(sessionId: Id, sha256: string): Source | undefined {
    const source = this.db
      .select()
      .from(schema.sources)
      .where(and(eq(schema.sources.sessionId, sessionId), eq(schema.sources.sha256, sha256)))
      .get();
    return source ? Source.parse(source) : undefined;
  }

  listSources(sessionId: Id): Source[] {
    return this.db
      .select()
      .from(schema.sources)
      .where(eq(schema.sources.sessionId, sessionId))
      .orderBy(asc(schema.sources.label))
      .all()
      .map((row) => Source.parse(row));
  }

  getSource(id: Id): Source {
    const source = this.db.select().from(schema.sources).where(eq(schema.sources.id, id)).get();
    if (!source) throw E.notFound({ what: "source", id });
    return Source.parse(source);
  }

  /** Only these fields can be changed later; checksum, file name and size stay as collected. */
  updateSource(
    id: Id,
    patch: Partial<
      Pick<
        Source,
        | "deviceId"
        | "sourceKind"
        | "title"
        | "label"
        | "mainImageId"
        | "continuesSourceId"
        | "volumeMode"
        | "volumeManualGainDb"
        | "isVolumeCompressed"
        | "originalPath"
        | "sizeBytes"
        | "sha256"
        | "role"
        | "contextOrder"
        | "contextMade"
        | "imageDescription"
        | "metadata"
      >
    >,
  ): Source {
    const source = this.db.select().from(schema.sources).where(eq(schema.sources.id, id)).get();
    if (!source) throw E.notFound({ what: "source", id });
    const next = Source.parse({ ...source, ...patch });
    this.db.update(schema.sources).set(next).where(eq(schema.sources.id, id)).run();
    return next;
  }

  /**
   * Remove a source from the project (the original file stays untouched). Time evidence, anchors and
   * audio analysis go along via foreign key; diary frames on this page are removed,
   * entries without frames deleted. A device without sources disappears as well.
   */
  deleteSource(id: Id): void {
    const source = this.getSource(id);
    this.transaction(() => {
      for (const diaryEntry of this.listDiaryEntries(source.sessionId)) {
        if (!diaryEntry.frames.some((frame) => frame.sourceId === id)) continue;
        const frames = diaryEntry.frames.filter((frame) => frame.sourceId !== id);
        if (frames.length) this.updateDiaryEntry(diaryEntry.id, { frames });
        else this.deleteDiaryEntry(diaryEntry.id);
      }
      this.db.delete(schema.sources).where(eq(schema.sources.id, id)).run();
      if (source.deviceId) this.deleteDeviceIfEmpty(source.deviceId);
    });
  }

  /**
   * Hand a source over to another session, under one of that session's devices. It gets the next free short label
   * there; everything that hangs on the source alone (time evidence, transcript, notes, analysis) goes along. What
   * ties it to other sources (anchors, diary frames, follow-ups) is the caller's to settle, see `rehomeAnchor` and
   * `rehomeDiaryEntry`.
   */
  rehomeSource(id: Id, sessionId: Id, deviceId: Id | null): Source {
    const source = this.getSource(id);
    const label = this.nextLabel(sessionId, source.sourceKind);
    this.db.update(schema.sources).set({ sessionId, deviceId, label }).where(eq(schema.sources.id, id)).run();
    return this.getSource(id);
  }

  /** Hand an anchor over to another session; both of its sources must be there. */
  rehomeAnchor(id: Id, sessionId: Id): void {
    this.db.update(schema.anchors).set({ sessionId }).where(eq(schema.anchors.id, id)).run();
  }

  /** Hand a diary entry over to another session; the pages its frames are on must be there. */
  rehomeDiaryEntry(id: Id, sessionId: Id): void {
    this.db.update(schema.diaryEntries).set({ sessionId }).where(eq(schema.diaryEntries.id, id)).run();
  }

  /** Delete a device if no source belongs to it anymore. Returns whether it was deleted. */
  deleteDeviceIfEmpty(id: Id): boolean {
    const rest = this.db.select().from(schema.sources).where(eq(schema.sources.deviceId, id)).all();
    if (rest.length) return false;
    this.db.delete(schema.devices).where(eq(schema.devices.id, id)).run();
    return true;
  }

  // ── Zeitbelege ───────────────────────────────────────────────────────────

  addEvidence(input: WithOptionalId<In<typeof TimeEvidence>>): TimeEvidence {
    const evidence = TimeEvidence.parse({ ...input, id: input.id ?? randomUUID() });
    this.db.insert(schema.evidence).values(evidence).run();
    return evidence;
  }

  /** Time evidence of all sources of a session in the order it was added, including switched-off evidence. */
  listEvidence(sessionId: Id): TimeEvidence[] {
    return this.db
      .select({ e: schema.evidence })
      .from(schema.evidence)
      .innerJoin(schema.sources, eq(schema.sources.id, schema.evidence.sourceId))
      .where(eq(schema.sources.sessionId, sessionId))
      .orderBy(sql`${schema.evidence}.rowid`)
      .all()
      .map((row) => TimeEvidence.parse(row.e));
  }

  getEvidence(id: Id): TimeEvidence {
    const row = this.db.select().from(schema.evidence).where(eq(schema.evidence.id, id)).get();
    if (!row) throw E.notFound({ what: "evidence", id });
    return TimeEvidence.parse(row);
  }

  setEvidenceEnabled(id: Id, enabled: boolean): void {
    this.db.update(schema.evidence).set({ enabled }).where(eq(schema.evidence.id, id)).run();
  }

  /** Say whether the date of a piece of time evidence is still unknown (`TimeEvidence.isDateUnknown`). */
  setTimeEvidenceDateUnknown(id: Id, isDateUnknown: boolean): void {
    this.db.update(schema.evidence).set({ isDateUnknown }).where(eq(schema.evidence.id, id)).run();
  }

  /** Shift the time of day of a piece of time evidence (e.g. when the session date is corrected). */
  updateEvidenceTime(id: Id, plainDateTimeMs: PlainDateTimeMs): void {
    this.db.update(schema.evidence).set({ plainDateTimeMs }).where(eq(schema.evidence.id, id)).run();
  }

  deleteEvidence(id: Id): void {
    this.db.delete(schema.evidence).where(eq(schema.evidence.id, id)).run();
  }

  // ── Sync-Anker ───────────────────────────────────────────────────────────

  /** Create an anchor. */
  addAnchor(input: WithOptionalId<In<typeof SyncAnchor>>): SyncAnchor {
    const anchor = SyncAnchor.parse({ ...input, id: input.id ?? randomUUID() });
    this.db.insert(schema.anchors).values(toAnchorRow(anchor)).run();
    return anchor;
  }

  /** Replace all unconfirmed suggestions of a session with new ones. */
  replaceProposedAnchors(sessionId: Id, proposals: WithOptionalId<In<typeof SyncAnchor>>[]): SyncAnchor[] {
    return this.transaction(() => {
      this.db
        .delete(schema.anchors)
        .where(and(eq(schema.anchors.sessionId, sessionId), eq(schema.anchors.proposed, true)))
        .run();
      return proposals.map((proposal) => this.addAnchor({ ...proposal, sessionId, proposed: true }));
    });
  }

  /**
   * Replace what an anchor holds with new values. It keeps its id, which decisions about conflicts name, and its place
   * in the order of `listAnchors`: a device with several anchors takes its clock from the first of them.
   */
  updateAnchor(input: In<typeof SyncAnchor>): void {
    const anchor = SyncAnchor.parse(input);
    this.db.update(schema.anchors).set(toAnchorRow(anchor)).where(eq(schema.anchors.id, anchor.id)).run();
  }

  /** Accept a suggestion: from now on it counts for determining times. */
  confirmAnchor(id: Id): void {
    this.db.update(schema.anchors).set({ proposed: false, enabled: true }).where(eq(schema.anchors.id, id)).run();
  }

  listAnchors(sessionId: Id): SyncAnchor[] {
    return this.db
      .select()
      .from(schema.anchors)
      .where(eq(schema.anchors.sessionId, sessionId))
      .all()
      .map((row) =>
        SyncAnchor.parse({
          id: row.id,
          sessionId: row.sessionId,
          kind: row.kind,
          a: { sourceId: row.aSourceId, atMediaMs: row.aAtMediaMs },
          b: { sourceId: row.bSourceId, atMediaMs: row.bAtMediaMs },
          uncertaintyMs: row.uncertaintyMs,
          note: row.note,
          enabled: row.enabled,
          proposed: row.proposed,
          confidence: row.confidence,
          matchingSharpSoundCount: row.matchingSharpSoundCount,
        }),
      );
  }

  getAnchor(id: Id): SyncAnchor {
    const row = this.db.select().from(schema.anchors).where(eq(schema.anchors.id, id)).get();
    if (!row) throw E.notFound({ what: "anchor", id });
    return this.listAnchors(row.sessionId).find((anchor) => anchor.id === id)!;
  }

  deleteAnchor(id: Id): void {
    this.db.delete(schema.anchors).where(eq(schema.anchors.id, id)).run();
  }

  // ── Tonspur-Analyse ──────────────────────────────────────────────────────

  /** Store a source's analysis (replaces the previous one). Cache: does not clear the history. */
  saveAudioAnalysis(input: In<typeof AudioAnalysis>): AudioAnalysis {
    const analysis = AudioAnalysis.parse(input);
    const row = { ...analysis, envelope: Buffer.from(analysis.envelope) };
    this.db
      .insert(schema.audioAnalysis)
      .values(row)
      .onConflictDoUpdate({ target: schema.audioAnalysis.sourceId, set: row })
      .run();
    return analysis;
  }

  listAudioAnalyses(sessionId: Id): AudioAnalysis[] {
    return this.db
      .select({ a: schema.audioAnalysis })
      .from(schema.audioAnalysis)
      .innerJoin(schema.sources, eq(schema.sources.id, schema.audioAnalysis.sourceId))
      .where(eq(schema.sources.sessionId, sessionId))
      .all()
      .map(({ a: analysis }) => AudioAnalysis.parse({ ...analysis, envelope: new Uint8Array(analysis.envelope) }));
  }

  // ── Last export ──────────────────────────────────────────────────────────

  /** Store the state of an export (replaces this session's previous one in the same folder). */
  saveExportRecord(input: In<typeof ExportRecord>): ExportRecord {
    const exportRecord = ExportRecord.parse(input);
    this.db
      .insert(schema.exportRecords)
      .values(exportRecord)
      .onConflictDoUpdate({ target: [schema.exportRecords.sessionId, schema.exportRecords.folder], set: exportRecord })
      .run();
    return exportRecord;
  }

  deleteExportRecord(sessionId: Id): void {
    this.db.delete(schema.exportRecords).where(eq(schema.exportRecords.sessionId, sessionId)).run();
  }

  /** The session's exports, one per folder, the newest first; without those whose state can no longer be read. */
  listExportRecords(sessionId: Id): ExportRecord[] {
    return this.db
      .select()
      .from(schema.exportRecords)
      .where(eq(schema.exportRecords.sessionId, sessionId))
      .orderBy(desc(schema.exportRecords.exportedAt), desc(sql`rowid`))
      .all()
      .flatMap((row) => ExportRecord.safeParse(row).data ?? []);
  }

  /**
   * The session's last export, whichever folder it went into: the newest that is finished, otherwise the newest at all.
   * Null if there is none that can be read.
   */
  getExportRecord(sessionId: Id): ExportRecord | null {
    const exportRecords = this.listExportRecords(sessionId);
    return exportRecords.find((exportRecord) => !exportRecord.isIncomplete) ?? exportRecords[0] ?? null;
  }

  // ── Tagebuch ─────────────────────────────────────────────────────────────

  addDiaryEntry(input: WithOptionalId<In<typeof DiaryEntry>>): DiaryEntry {
    const diaryEntry = DiaryEntry.parse({ ...input, id: input.id ?? randomUUID() });
    this.db.insert(schema.diaryEntries).values(diaryEntry).run();
    return diaryEntry;
  }

  listDiaryEntries(sessionId: Id): DiaryEntry[] {
    return this.db
      .select()
      .from(schema.diaryEntries)
      .where(eq(schema.diaryEntries.sessionId, sessionId))
      .orderBy(sql`rowid`) // order of creation
      .all()
      .map((row) => DiaryEntry.parse(row));
  }

  updateDiaryEntry(id: Id, patch: Partial<Omit<DiaryEntry, "id" | "sessionId">>): DiaryEntry {
    const diaryEntry = this.db.select().from(schema.diaryEntries).where(eq(schema.diaryEntries.id, id)).get();
    if (!diaryEntry) throw E.notFound({ what: "diaryEntry", id });
    const next = DiaryEntry.parse({ ...diaryEntry, ...patch });
    this.db.update(schema.diaryEntries).set(next).where(eq(schema.diaryEntries.id, id)).run();
    return next;
  }

  getDiaryEntry(id: Id): DiaryEntry {
    const diaryEntry = this.db.select().from(schema.diaryEntries).where(eq(schema.diaryEntries.id, id)).get();
    if (!diaryEntry) throw E.notFound({ what: "diaryEntry", id });
    return DiaryEntry.parse(diaryEntry);
  }

  deleteDiaryEntry(id: Id): void {
    this.db.delete(schema.diaryEntries).where(eq(schema.diaryEntries.id, id)).run();
  }

  // ── Scan pages ───────────────────────────────────────────────────────────

  /** What is entered for the scan pages of a session's diary scans, by short label of the scan and page. */
  listScanPages(sessionId: Id): ScanPage[] {
    return this.db
      .select({ page: schema.scanPages })
      .from(schema.scanPages)
      .innerJoin(schema.sources, eq(schema.sources.id, schema.scanPages.sourceId))
      .where(eq(schema.sources.sessionId, sessionId))
      .orderBy(asc(schema.sources.label), asc(schema.scanPages.scanPageIndex))
      .all()
      .map(({ page }) => ScanPage.parse(page));
  }

  /** What is entered for one scan page; all defaults if nothing is. */
  getScanPage(sourceId: Id, scanPageIndex: number): ScanPage {
    const row = this.db
      .select()
      .from(schema.scanPages)
      .where(and(eq(schema.scanPages.sourceId, sourceId), eq(schema.scanPages.scanPageIndex, scanPageIndex)))
      .get();
    return ScanPage.parse(row ?? { sourceId, scanPageIndex });
  }

  /**
   * Change what is entered for a scan page; only the fields given. A page that ends up with all defaults loses its row,
   * so the table holds only pages where something is entered.
   */
  updateScanPage(
    sourceId: Id,
    scanPageIndex: number,
    patch: Partial<Omit<ScanPage, "sourceId" | "scanPageIndex">>,
  ): ScanPage {
    this.getSource(sourceId);
    const next = ScanPage.parse({ ...this.getScanPage(sourceId, scanPageIndex), ...patch, sourceId, scanPageIndex });
    const page = and(eq(schema.scanPages.sourceId, sourceId), eq(schema.scanPages.scanPageIndex, scanPageIndex));
    const isDefault =
      next.ownDiaryPageLabel === null &&
      next.isScanSpread === null &&
      !next.hasNoDiaryEntry &&
      next.rotationDegrees === 0;
    if (isDefault) this.db.delete(schema.scanPages).where(page).run();
    else
      this.db
        .insert(schema.scanPages)
        .values(next)
        .onConflictDoUpdate({ target: [schema.scanPages.sourceId, schema.scanPages.scanPageIndex], set: next })
        .run();
    return next;
  }

  /**
   * Cached page counts of the session's PDF scans, by source id; only counts read from the file as it is now (same
   * checksum). Missing = not read yet.
   */
  getScanPageCounts(sessionId: Id): Map<Id, number> {
    const rows = this.db
      .select({ sourceId: schema.scanPageCounts.sourceId, scanPageCount: schema.scanPageCounts.scanPageCount })
      .from(schema.scanPageCounts)
      .innerJoin(schema.sources, eq(schema.sources.id, schema.scanPageCounts.sourceId))
      .where(and(eq(schema.sources.sessionId, sessionId), eq(schema.sources.sha256, schema.scanPageCounts.sha256)))
      .all();
    return new Map(rows.map((row) => [row.sourceId, row.scanPageCount]));
  }

  /** Store the page count read from a PDF scan with the given checksum. Cache: does not clear the history. */
  saveScanPageCount(sourceId: Id, sha256: string, scanPageCount: number): void {
    const row = { sourceId, sha256, scanPageCount };
    this.db
      .insert(schema.scanPageCounts)
      .values(row)
      .onConflictDoUpdate({ target: schema.scanPageCounts.sourceId, set: row })
      .run();
  }

  // ── Mitschrift ───────────────────────────────────────────────────────────

  addTranscriptLine(input: WithOptionalId<In<typeof TranscriptLine>>): TranscriptLine {
    const line = TranscriptLine.parse({ ...input, id: input.id ?? randomUUID() });
    this.db.insert(schema.transcriptLines).values(line).run();
    return line;
  }

  /**
   * Adds many lines at once, in the order given: a long transcript has thousands, so the statement is prepared once.
   */
  addTranscriptLines(inputs: readonly WithOptionalId<In<typeof TranscriptLine>>[]): void {
    const insertStatement = this.db
      .insert(schema.transcriptLines)
      .values({
        id: sql.placeholder("id"),
        sourceId: sql.placeholder("sourceId"),
        atMediaMs: sql.placeholder("atMediaMs"),
        speaker: sql.placeholder("speaker"),
        text: sql.placeholder("text"),
        isUnreadImport: sql.placeholder("isUnreadImport"),
      })
      .prepare();
    this.transaction(() => {
      for (const input of inputs) insertStatement.run(TranscriptLine.parse({ ...input, id: input.id ?? randomUUID() }));
    });
  }

  /** All lines of a session's sources, sorted by position per source; at the same position in order of creation. */
  listTranscriptLines(sessionId: Id): TranscriptLine[] {
    return this.db
      .select({ l: schema.transcriptLines })
      .from(schema.transcriptLines)
      .innerJoin(schema.sources, eq(schema.sources.id, schema.transcriptLines.sourceId))
      .where(eq(schema.sources.sessionId, sessionId))
      .orderBy(
        asc(schema.transcriptLines.sourceId),
        asc(schema.transcriptLines.atMediaMs),
        sql`${schema.transcriptLines}.rowid`,
      )
      .all()
      .map(({ l: line }) => TranscriptLine.parse(line));
  }

  getTranscriptLine(id: Id): TranscriptLine {
    const line = this.db.select().from(schema.transcriptLines).where(eq(schema.transcriptLines.id, id)).get();
    if (!line) throw E.notFound({ what: "line", id });
    return TranscriptLine.parse(line);
  }

  updateTranscriptLine(id: Id, patch: Partial<Omit<TranscriptLine, "id" | "sourceId">>): TranscriptLine {
    const next = TranscriptLine.parse({ ...this.getTranscriptLine(id), ...patch });
    this.db.update(schema.transcriptLines).set(next).where(eq(schema.transcriptLines.id, id)).run();
    return next;
  }

  /** Marks lines as read (`TranscriptLine.isUnreadImport`); returns the recordings of the lines that exist. */
  markTranscriptLinesRead(ids: readonly Id[]): Id[] {
    // As one JSON value: SQLite takes at most 32,766 parameters, and “all lines” of a session can be more.
    return this.db
      .update(schema.transcriptLines)
      .set({ isUnreadImport: false })
      .where(sql`${schema.transcriptLines.id} IN (SELECT value FROM json_each(${JSON.stringify(ids)}))`)
      .returning({ sourceId: schema.transcriptLines.sourceId })
      .all()
      .map((line) => line.sourceId);
  }

  deleteTranscriptLine(id: Id): void {
    this.db.delete(schema.transcriptLines).where(eq(schema.transcriptLines.id, id)).run();
  }

  /** Deletes the whole transcript of a recording. */
  deleteTranscriptLinesOfSource(sourceId: Id): void {
    this.db.delete(schema.transcriptLines).where(eq(schema.transcriptLines.sourceId, sourceId)).run();
  }

  // ── Notes on files ──────────────────────────────────────────────────────

  addSourceNote(input: WithOptionalId<Omit<In<typeof SourceNote>, "createdAt">> & { createdAt?: string }): SourceNote {
    const note = SourceNote.parse({
      ...input,
      id: input.id ?? randomUUID(),
      createdAt: input.createdAt ?? getNowIso(),
    });
    this.db.insert(schema.sourceNotes).values(note).run();
    return note;
  }

  // ── Episodes by hand ─────────────────────────────────────────────────────

  addEpisodeEdit(input: Omit<In<typeof EpisodeEdit>, "id" | "createdAt">): EpisodeEdit {
    const episodeEdit = EpisodeEdit.parse({ ...input, id: randomUUID(), createdAt: getNowIso() });
    this.db.insert(schema.episodeEdits).values(episodeEdit).run();
    return episodeEdit;
  }

  /** Adjustments of a session in the order they were made (later ones apply last). */
  listEpisodeEdits(sessionId: Id): EpisodeEdit[] {
    return this.db
      .select({ e: schema.episodeEdits })
      .from(schema.episodeEdits)
      .innerJoin(schema.sources, eq(schema.sources.id, schema.episodeEdits.sourceId))
      .where(eq(schema.sources.sessionId, sessionId))
      .orderBy(asc(schema.episodeEdits.createdAt), asc(schema.episodeEdits.id))
      .all()
      .map(({ e: episodeEdit }) => EpisodeEdit.parse(episodeEdit));
  }

  /** Discard all manual adjustments of a session. */
  clearEpisodeEdits(sessionId: Id): void {
    for (const episodeEdit of this.listEpisodeEdits(sessionId))
      this.db.delete(schema.episodeEdits).where(eq(schema.episodeEdits.id, episodeEdit.id)).run();
  }

  // ── Notes on files (continued) ──────────────────────────────────────────
  /** Notes of all sources of a session: per source first those without a range, then by position. */
  listSourceNotes(sessionId: Id): SourceNote[] {
    return this.db
      .select({ n: schema.sourceNotes })
      .from(schema.sourceNotes)
      .innerJoin(schema.sources, eq(schema.sources.id, schema.sourceNotes.sourceId))
      .where(eq(schema.sources.sessionId, sessionId))
      .orderBy(asc(schema.sourceNotes.sourceId), asc(schema.sourceNotes.fromMediaMs), asc(schema.sourceNotes.createdAt))
      .all()
      .map(({ n: note }) => SourceNote.parse(note));
  }

  getSourceNote(id: Id): SourceNote {
    const note = this.db.select().from(schema.sourceNotes).where(eq(schema.sourceNotes.id, id)).get();
    if (!note) throw E.notFound({ what: "note", id });
    return SourceNote.parse(note);
  }

  updateSourceNote(id: Id, patch: Partial<Omit<SourceNote, "id" | "sourceId" | "createdAt">>): SourceNote {
    const next = SourceNote.parse({ ...this.getSourceNote(id), ...patch });
    this.db.update(schema.sourceNotes).set(next).where(eq(schema.sourceNotes.id, id)).run();
    return next;
  }

  deleteSourceNote(id: Id): void {
    this.db.delete(schema.sourceNotes).where(eq(schema.sourceNotes.id, id)).run();
  }

  // ── Everything for determining times ─────────────────────────────────────

  /** Load everything `resolveTimeline` (`packages/core/src/resolve.ts`) needs for a session at once. */
  loadResolveInput(sessionId: Id): ResolveInput {
    return {
      session: this.getSession(sessionId),
      devices: this.listDevices(sessionId),
      sources: this.listSources(sessionId),
      evidence: this.listEvidence(sessionId),
      anchors: this.listAnchors(sessionId),
      diaryEntries: this.listDiaryEntries(sessionId),
    };
  }
}

/**
 * Brings a project file just opened to the schema of this version, after a backup if `options` ask for one. A file from
 * a newer version is refused; if anything fails, the file stays at its old state.
 *
 * @param fillComputedColumns Writes what a stage added but SQL cannot compute, given the version the file had. It runs
 *   after all stages, so it works with today's tables, and in their transaction, so no file is left half filled.
 */
function updateSchema(
  sqlite: Database.Database,
  path: string,
  options: OpenOptions,
  fillComputedColumns: (previousSchemaVersion: number) => void,
): void {
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  const version = sqlite.pragma("user_version", { simple: true }) as number;
  if (version > SCHEMA_VERSION) throw E.schemaTooNew({ found: version, supported: SCHEMA_VERSION });
  if (options.backupBeforeMigration && version > 0 && version < SCHEMA_VERSION) {
    try {
      vacuumInto(sqlite, getNextBackupPath(path, "before-update"));
    } catch (error) {
      throw E.migrationBackupFailed({ reason: (error as Error).message }, { cause: error });
    }
    rotateBackups(path, "before-update");
  }
  // All missing stages in one transaction: if one fails, the file stays at its old state.
  sqlite.transaction(() => {
    for (let migrationVersion = version; migrationVersion < SCHEMA_VERSION; migrationVersion++)
      sqlite.exec(MIGRATIONS[migrationVersion]!);
    fillComputedColumns(version);
    sqlite.pragma(`user_version = ${SCHEMA_VERSION}`);
  })();
}

/** An anchor as its table holds it: each of the two sides `a` and `b` in two columns. */
function toAnchorRow({ a: aPoint, b: bPoint, ...anchor }: SyncAnchor): typeof schema.anchors.$inferInsert {
  return {
    ...anchor,
    aSourceId: aPoint.sourceId,
    aAtMediaMs: aPoint.atMediaMs,
    bSourceId: bPoint.sourceId,
    bAtMediaMs: bPoint.atMediaMs,
  };
}
