/**
 * Zugriff auf eine .feldspur-Projektdatei (eine SQLite-Datei).
 *
 * Läuft nur im Electron-Hauptprozess bzw. in Node, nie im Renderer.
 * Alle Eingaben werden mit den Zod-Schemas aus model.ts geprüft, bevor sie
 * gespeichert werden.
 *
 * Geöffnet wird die Datei in `apps/desktop/src/main/state.ts`. Von dort reichen die Module des Hauptprozesses
 * (`apps/desktop/src/main/*.ts`, `ipc/`) und `packages/media` (Einsammeln, Tonspur-Analyse, Ausgeben) den
 * `ProjectStore` weiter und rufen seine Methoden auf. Die Methoden sind schlicht gehalten (je Tabelle anlegen,
 * lesen, ändern, löschen); die Fachregeln stehen bei den Aufrufern, die Tabellen in `packages/core/src/db/schema.ts`.
 *
 * Rückgängig: Die Methoden zeichnen selbst keine Schritte auf. Das tut der Aufrufer mit `history.record`
 * (`packages/core/src/db/history.ts`); was daran vorbei geschrieben wird, leert den Verlauf (außer Zwischenspeicher).
 */
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import Database from "better-sqlite3";
import { and, asc, eq, inArray, or, sql } from "drizzle-orm";
import type { z } from "zod";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import {
  AudioAnalysis,
  ExportRecord,
  Device,
  DiaryEntry,
  FieldSession,
  Person,
  Source,
  SourceNote,
  EpisodeEdit,
  SyncAnchor,
  TimeEvidence,
  TranscriptLine,
  type Id,
  type SourceKind,
} from "../model.ts";
import type { ResolveInput } from "../resolve.ts";
import { FILE_FORMAT, nextBackupPath, rotateBackups, SCHEMA_VERSION, vacuumInto } from "./backup.ts";
import { History } from "./history.ts";
import { MIGRATIONS } from "./migrations.ts";
import * as schema from "./schema.ts";
import { nowIso } from "../time.ts";
import { defineErrors, type ErrorsOf, missing, outside, state } from "../errors.ts";

const E = defineErrors("core/db", {
  projectExists: state<{ path: string }>(),
  schemaTooNew: outside<{ found: number; supported: number }>(),
  migrationBackupFailed: outside<{ reason: string }>(),
  backupWouldReplaceProject: state(),
  notFound: missing<{ what: string; id: string }>(),
});
/** Fehler aus diesem Modul; die Texte dazu stehen in `apps/desktop/src/renderer/errors/texts/`. */
export type DbErrors = ErrorsOf<typeof E>;

export { FILE_FORMAT, SCHEMA_VERSION };

/** Kurzzeichen je Art der Quelle: Buchstabe und Stellenzahl der laufenden Nummer (V-01, F-001). */
const LABEL_PREFIX: Record<SourceKind, { prefix: string; digits: number }> = {
  video: { prefix: "V", digits: 2 },
  audio: { prefix: "A", digits: 2 },
  photo: { prefix: "F", digits: 3 },
  diary: { prefix: "T", digits: 2 },
  note: { prefix: "N", digits: 2 },
  gps: { prefix: "G", digits: 2 },
  other: { prefix: "X", digits: 2 },
};

// Eingaben: wie das Zod-Schema vor dem Einsetzen der Standardwerte; die Id darf fehlen und wird dann vergeben.
type In<T extends z.ZodType> = z.input<T>;
type WithOptionalId<T> = Omit<T, "id"> & { id?: Id };

/** Optionen beim Öffnen oder Anlegen einer Projektdatei. */
export interface OpenOptions {
  /**
   * Pfad zu einer better_sqlite3.node für eine andere Laufzeit. Electron braucht
   * eine eigene Bauart (andere ABI) als Node, in dem die Tests laufen.
   */
  nativeBinding?: string;
  /**
   * Vor dem Aktualisieren einer älteren Projektdatei (Migration) eine Sicherung im Sicherungsordner anlegen. Lässt
   * sie sich nicht anlegen, wird die Datei nicht angefasst und das Öffnen schlägt fehl.
   */
  backupBeforeMigration?: boolean;
}

/**
 * Eine geöffnete Projektdatei. Je Projekt gibt es eine Instanz; anlegen über `ProjectStore.create` oder
 * `ProjectStore.open`, am Ende `close()`.
 */
export class ProjectStore {
  /** Drizzle-Zugang zu den Tabellen aus schema.ts. */
  readonly db: BetterSQLite3Database<typeof schema>;
  /** Rückgängig/Wiederholen für Aktionen, die über `history.record` laufen. */
  readonly history: History;
  private constructor(
    private readonly sqlite: Database.Database,
    readonly path: string,
  ) {
    this.db = drizzle(sqlite, { schema });
    this.history = new History(sqlite);
  }

  /** Neue Projektdatei anlegen. Schlägt fehl, wenn die Datei schon ein Projekt ist. */
  static create(path: string, opts: { name: string } & OpenOptions): ProjectStore {
    const store = ProjectStore.open(path, opts);
    if (store.getMeta("name") !== undefined) {
      store.close();
      throw E.projectExists({ path });
    }
    store.setMeta("name", opts.name);
    store.setMeta("created_at", nowIso());
    return store;
  }

  /** Projektdatei öffnen und bei Bedarf auf den aktuellen Stand migrieren. `:memory:` für Tests. */
  static open(path: string, opts: OpenOptions = {}): ProjectStore {
    const sqlite = new Database(path, opts.nativeBinding ? { nativeBinding: opts.nativeBinding } : {});
    sqlite.pragma("journal_mode = WAL");
    sqlite.pragma("foreign_keys = ON");
    const version = sqlite.pragma("user_version", { simple: true }) as number;
    if (version > SCHEMA_VERSION) {
      sqlite.close();
      throw E.schemaTooNew({ found: version, supported: SCHEMA_VERSION });
    }
    if (opts.backupBeforeMigration && version > 0 && version < SCHEMA_VERSION) {
      const dest = nextBackupPath(path, "vor-Aktualisierung");
      try {
        vacuumInto(sqlite, dest);
      } catch (e) {
        sqlite.close();
        throw E.migrationBackupFailed({ reason: (e as Error).message }, { cause: e });
      }
      rotateBackups(path, "vor-Aktualisierung");
    }
    // Alle fehlenden Stufen in einer Transaktion: Scheitert eine, bleibt die Datei auf ihrem alten Stand.
    sqlite.transaction(() => {
      for (let v = version; v < SCHEMA_VERSION; v++) sqlite.exec(MIGRATIONS[v]!);
      sqlite.pragma(`user_version = ${SCHEMA_VERSION}`);
    })();
    const store = new ProjectStore(sqlite, path);
    if (store.getMeta("format") === undefined) store.setMeta("format", FILE_FORMAT);
    return store;
  }

  close(): void {
    this.sqlite.close();
  }

  /** Vollständige Kopie der Projektdatei nach `dest` schreiben (auch während sie offen ist). */
  backupTo(dest: string): void {
    if (resolve(dest) === resolve(this.path)) throw E.backupWouldReplaceProject();
    vacuumInto(this.sqlite, dest);
  }

  /** Zahl der Änderungen seit dem Öffnen (zählt nur hoch); so erkennt die App, ob es Neues zu sichern gibt. */
  changeCount(): number {
    return (this.sqlite.prepare("SELECT total_changes() AS n").get() as { n: number }).n;
  }

  /** Mehrere Änderungen ganz oder gar nicht ausführen. */
  transaction<T>(fn: () => T): T {
    return this.sqlite.transaction(fn)();
  }

  /**
   * Angabe zur Projektdatei lesen (Tabelle `project_meta`): `name`, `format`, `created_at`, nach „Als Kopie öffnen“
   * auch `restored_from` und `restored_at`.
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

  // ── Einsätze ─────────────────────────────────────────────────────────────

  addSession(input: WithOptionalId<In<typeof FieldSession>>): FieldSession {
    const s = FieldSession.parse({ ...input, id: input.id ?? randomUUID() });
    this.db.insert(schema.sessions).values(s).run();
    return s;
  }

  listSessions(): FieldSession[] {
    return this.db
      .select()
      .from(schema.sessions)
      .orderBy(asc(schema.sessions.date))
      .all()
      .map((r) => FieldSession.parse(r));
  }

  getSession(id: Id): FieldSession {
    const r = this.db.select().from(schema.sessions).where(eq(schema.sessions.id, id)).get();
    if (!r) throw E.notFound({ what: "session", id });
    return FieldSession.parse(r);
  }

  updateSession(id: Id, patch: Partial<Omit<FieldSession, "id">>): FieldSession {
    const next = FieldSession.parse({ ...this.getSession(id), ...patch, id });
    this.db.update(schema.sessions).set(next).where(eq(schema.sessions.id, id)).run();
    return next;
  }

  /**
   * Einsatz mit allem, was dazugehört, aus dem Projekt nehmen (Originaldateien und frühere Ausgaben bleiben
   * unberührt). Die abhängigen Zeilen werden ausdrücklich vor dem Einsatz gelöscht, nicht erst per Fremdschlüssel:
   * So steht jede Löschung als eigener Befehl im Verlauf, und Rückgängig holt alles zurück.
   */
  deleteSession(id: Id): void {
    this.getSession(id);
    this.transaction(() => {
      const sourceIds = this.db
        .select({ id: schema.sources.id })
        .from(schema.sources)
        .where(eq(schema.sources.sessionId, id))
        .all()
        .map((r) => r.id);
      if (sourceIds.length) {
        for (const t of [
          schema.evidence,
          schema.transcriptLines,
          schema.sourceNotes,
          schema.episodeEdits,
          schema.audioAnalysis,
        ])
          this.db.delete(t).where(inArray(t.sourceId, sourceIds)).run();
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
      this.db.delete(schema.sessions).where(eq(schema.sessions.id, id)).run();
    });
  }

  // ── Personen ─────────────────────────────────────────────────────────────

  addPerson(input: WithOptionalId<In<typeof Person>>): Person {
    const p = Person.parse({ ...input, id: input.id ?? randomUUID() });
    this.db.insert(schema.persons).values(p).run();
    return p;
  }

  listPersons(): Person[] {
    return this.db
      .select()
      .from(schema.persons)
      .all()
      .map((r) => Person.parse(r));
  }

  // ── Geräte ───────────────────────────────────────────────────────────────

  addDevice(input: WithOptionalId<In<typeof Device>>): Device {
    const d = Device.parse({ ...input, id: input.id ?? randomUUID() });
    this.transaction(() => {
      // Genau eine Referenzuhr je Einsatz: Die bisherige verliert den Status.
      if (d.isReference) this.clearReference(d.sessionId);
      this.db.insert(schema.devices).values(d).run();
    });
    return d;
  }

  listDevices(sessionId: Id): Device[] {
    return this.db
      .select()
      .from(schema.devices)
      .where(eq(schema.devices.sessionId, sessionId))
      .all()
      .map((r) => Device.parse(r));
  }

  getDevice(id: Id): Device {
    const r = this.db.select().from(schema.devices).where(eq(schema.devices.id, id)).get();
    if (!r) throw E.notFound({ what: "device", id });
    return Device.parse(r);
  }

  updateDevice(id: Id, patch: Partial<Omit<Device, "id" | "sessionId">>): Device {
    const next = Device.parse({ ...this.getDevice(id), ...patch });
    this.transaction(() => {
      if (next.isReference) this.clearReference(next.sessionId);
      this.db.update(schema.devices).set(next).where(eq(schema.devices.id, id)).run();
    });
    return next;
  }

  /** Dieses Gerät zur Referenzuhr machen. Alle anderen verlieren den Status. */
  setReferenceDevice(id: Id): Device {
    return this.updateDevice(id, {
      isReference: true,
      clockOffsetMs: 0,
      clockOffsetUncertaintyMs: 0,
      offsetBasis: "reference",
    });
  }

  /** Bisherige Referenzuhr des Einsatzes zurückstufen; ihre Abweichung gilt danach als unbekannt. */
  private clearReference(sessionId: Id): void {
    this.db
      .update(schema.devices)
      .set({ isReference: false, offsetBasis: "unknown" })
      .where(and(eq(schema.devices.sessionId, sessionId), eq(schema.devices.isReference, true)))
      .run();
  }

  // ── Quellen ──────────────────────────────────────────────────────────────

  /** Nächstes freies Kurzzeichen im Einsatz: V-03, F-012 … */
  nextLabel(sessionId: Id, kind: SourceKind): string {
    const { prefix, digits } = LABEL_PREFIX[kind];
    const used = this.db
      .select({ label: schema.sources.label })
      .from(schema.sources)
      .where(eq(schema.sources.sessionId, sessionId))
      .all()
      .map((r) => r.label)
      .filter((l) => l.startsWith(`${prefix}-`))
      .map((l) => Number(l.slice(prefix.length + 1)))
      .filter(Number.isFinite);
    const n = (used.length ? Math.max(...used) : 0) + 1;
    return `${prefix}-${String(n).padStart(digits, "0")}`;
  }

  /** Quelle anlegen. Ohne Angabe bekommt sie das nächste freie Kurzzeichen und den Importzeitpunkt „jetzt“. */
  addSource(
    input: WithOptionalId<Omit<In<typeof Source>, "label" | "importedAt">> & { label?: string; importedAt?: string },
  ): Source {
    const s = Source.parse({
      ...input,
      id: input.id ?? randomUUID(),
      label: input.label ?? this.nextLabel(input.sessionId, input.kind),
      importedAt: input.importedAt ?? nowIso(),
    });
    this.db.insert(schema.sources).values(s).run();
    return s;
  }

  /** Dieselbe Datei (gleiche Prüfsumme) im Einsatz suchen, damit sie nicht zweimal eingesammelt wird. */
  findSourceBySha(sessionId: Id, sha256: string): Source | undefined {
    const r = this.db
      .select()
      .from(schema.sources)
      .where(and(eq(schema.sources.sessionId, sessionId), eq(schema.sources.sha256, sha256)))
      .get();
    return r ? Source.parse(r) : undefined;
  }

  listSources(sessionId: Id): Source[] {
    return this.db
      .select()
      .from(schema.sources)
      .where(eq(schema.sources.sessionId, sessionId))
      .orderBy(asc(schema.sources.label))
      .all()
      .map((r) => Source.parse(r));
  }

  getSource(id: Id): Source {
    const r = this.db.select().from(schema.sources).where(eq(schema.sources.id, id)).get();
    if (!r) throw E.notFound({ what: "source", id });
    return Source.parse(r);
  }

  /** Nur diese Felder lassen sich nachträglich ändern; Prüfsumme, Dateiname und Größe bleiben wie eingesammelt. */
  updateSource(
    id: Id,
    patch: Partial<
      Pick<
        Source,
        | "deviceId"
        | "kind"
        | "title"
        | "label"
        | "partOf"
        | "follows"
        | "levelMode"
        | "levelGainDb"
        | "levelCompress"
        | "firstPage"
        | "pageSpread"
        | "originalPath"
        | "role"
        | "contextOrder"
        | "contextMade"
        | "metadata"
      >
    >,
  ): Source {
    const r = this.db.select().from(schema.sources).where(eq(schema.sources.id, id)).get();
    if (!r) throw E.notFound({ what: "source", id });
    const next = Source.parse({ ...r, ...patch });
    this.db.update(schema.sources).set(next).where(eq(schema.sources.id, id)).run();
    return next;
  }

  /**
   * Quelle aus dem Projekt nehmen (die Originaldatei bleibt unberührt). Zeitbelege, Anker und
   * Tonspur-Analyse gehen per Fremdschlüssel mit; Tagebuch-Rahmen auf dieser Seite werden entfernt,
   * Einträge ohne Rahmen gelöscht. Ein Gerät ohne Quellen verschwindet ebenfalls.
   */
  deleteSource(id: Id): void {
    const src = this.getSource(id);
    this.transaction(() => {
      for (const e of this.listDiaryEntries(src.sessionId)) {
        if (!e.regions.some((r) => r.sourceId === id)) continue;
        const regions = e.regions.filter((r) => r.sourceId !== id);
        if (regions.length) this.updateDiaryEntry(e.id, { regions });
        else this.deleteDiaryEntry(e.id);
      }
      this.db.delete(schema.sources).where(eq(schema.sources.id, id)).run();
      if (src.deviceId) this.deleteDeviceIfEmpty(src.deviceId);
    });
  }

  /** Gerät löschen, wenn ihm keine Quelle mehr gehört. Gibt zurück, ob es gelöscht wurde. */
  deleteDeviceIfEmpty(id: Id): boolean {
    const rest = this.db.select().from(schema.sources).where(eq(schema.sources.deviceId, id)).all();
    if (rest.length) return false;
    this.db.delete(schema.devices).where(eq(schema.devices.id, id)).run();
    return true;
  }

  // ── Zeitbelege ───────────────────────────────────────────────────────────

  addEvidence(input: WithOptionalId<In<typeof TimeEvidence>>): TimeEvidence {
    const e = TimeEvidence.parse({ ...input, id: input.id ?? randomUUID() });
    this.db.insert(schema.evidence).values(e).run();
    return e;
  }

  /** Zeitbelege aller Quellen eines Einsatzes, auch abgeschaltete. */
  listEvidence(sessionId: Id): TimeEvidence[] {
    return this.db
      .select({ e: schema.evidence })
      .from(schema.evidence)
      .innerJoin(schema.sources, eq(schema.sources.id, schema.evidence.sourceId))
      .where(eq(schema.sources.sessionId, sessionId))
      .all()
      .map((r) => TimeEvidence.parse(r.e));
  }

  getEvidence(id: Id): TimeEvidence {
    const row = this.db.select().from(schema.evidence).where(eq(schema.evidence.id, id)).get();
    if (!row) throw E.notFound({ what: "evidence", id });
    return TimeEvidence.parse(row);
  }

  setEvidenceEnabled(id: Id, enabled: boolean): void {
    this.db.update(schema.evidence).set({ enabled }).where(eq(schema.evidence.id, id)).run();
  }

  /** Uhrzeit eines Zeitbelegs verschieben (z. B. wenn das Einsatzdatum korrigiert wird). */
  updateEvidenceTime(id: Id, localMs: number): void {
    this.db.update(schema.evidence).set({ localMs }).where(eq(schema.evidence.id, id)).run();
  }

  deleteEvidence(id: Id): void {
    this.db.delete(schema.evidence).where(eq(schema.evidence.id, id)).run();
  }

  // ── Sync-Anker ───────────────────────────────────────────────────────────

  /** Anker anlegen. Die beiden Seiten `a` und `b` stehen in der Tabelle als je zwei Spalten. */
  addAnchor(input: WithOptionalId<In<typeof SyncAnchor>>): SyncAnchor {
    const a = SyncAnchor.parse({ ...input, id: input.id ?? randomUUID() });
    this.db
      .insert(schema.anchors)
      .values({
        id: a.id,
        sessionId: a.sessionId,
        kind: a.kind,
        aSourceId: a.a.sourceId,
        aAtMediaMs: a.a.atMediaMs,
        bSourceId: a.b.sourceId,
        bAtMediaMs: a.b.atMediaMs,
        uncertaintyMs: a.uncertaintyMs,
        note: a.note,
        enabled: a.enabled,
        proposed: a.proposed,
        confidence: a.confidence,
      })
      .run();
    return a;
  }

  /** Alle unbestätigten Vorschläge eines Einsatzes durch neue ersetzen. */
  replaceProposedAnchors(sessionId: Id, proposals: WithOptionalId<In<typeof SyncAnchor>>[]): SyncAnchor[] {
    return this.transaction(() => {
      this.db
        .delete(schema.anchors)
        .where(and(eq(schema.anchors.sessionId, sessionId), eq(schema.anchors.proposed, true)))
        .run();
      return proposals.map((p) => this.addAnchor({ ...p, sessionId, proposed: true }));
    });
  }

  /** Vorschlag übernehmen: zählt ab jetzt für die Zeitbestimmung. */
  confirmAnchor(id: Id): void {
    this.db.update(schema.anchors).set({ proposed: false, enabled: true }).where(eq(schema.anchors.id, id)).run();
  }

  listAnchors(sessionId: Id): SyncAnchor[] {
    return this.db
      .select()
      .from(schema.anchors)
      .where(eq(schema.anchors.sessionId, sessionId))
      .all()
      .map((r) =>
        SyncAnchor.parse({
          id: r.id,
          sessionId: r.sessionId,
          kind: r.kind,
          a: { sourceId: r.aSourceId, atMediaMs: r.aAtMediaMs },
          b: { sourceId: r.bSourceId, atMediaMs: r.bAtMediaMs },
          uncertaintyMs: r.uncertaintyMs,
          note: r.note,
          enabled: r.enabled,
          proposed: r.proposed,
          confidence: r.confidence,
        }),
      );
  }

  getAnchor(id: Id): SyncAnchor {
    const r = this.db.select().from(schema.anchors).where(eq(schema.anchors.id, id)).get();
    if (!r) throw E.notFound({ what: "anchor", id });
    return this.listAnchors(r.sessionId).find((a) => a.id === id)!;
  }

  deleteAnchor(id: Id): void {
    this.db.delete(schema.anchors).where(eq(schema.anchors.id, id)).run();
  }

  // ── Tonspur-Analyse ──────────────────────────────────────────────────────

  /** Analyse einer Quelle speichern (ersetzt die vorige). Zwischenspeicher: leert den Verlauf nicht. */
  saveAudioAnalysis(input: In<typeof AudioAnalysis>): AudioAnalysis {
    const a = AudioAnalysis.parse(input);
    const row = { ...a, envelope: Buffer.from(a.envelope) };
    this.db
      .insert(schema.audioAnalysis)
      .values(row)
      .onConflictDoUpdate({ target: schema.audioAnalysis.sourceId, set: row })
      .run();
    return a;
  }

  listAudioAnalyses(sessionId: Id): AudioAnalysis[] {
    return this.db
      .select({ a: schema.audioAnalysis })
      .from(schema.audioAnalysis)
      .innerJoin(schema.sources, eq(schema.sources.id, schema.audioAnalysis.sourceId))
      .where(eq(schema.sources.sessionId, sessionId))
      .all()
      .map(({ a }) => AudioAnalysis.parse({ ...a, envelope: new Uint8Array(a.envelope) }));
  }

  // ── Letzte Ausgabe ───────────────────────────────────────────────────────

  /** Stand der letzten Ausgabe speichern (ersetzt den vorigen dieses Einsatzes). */
  saveExportRecord(input: In<typeof ExportRecord>): ExportRecord {
    const r = ExportRecord.parse(input);
    this.db
      .insert(schema.exportRecords)
      .values(r)
      .onConflictDoUpdate({ target: schema.exportRecords.sessionId, set: r })
      .run();
    return r;
  }

  deleteExportRecord(sessionId: Id): void {
    this.db.delete(schema.exportRecords).where(eq(schema.exportRecords.sessionId, sessionId)).run();
  }

  /** null, wenn der Einsatz nie ausgegeben wurde oder der gespeicherte Stand sich nicht mehr lesen lässt. */
  getExportRecord(sessionId: Id): ExportRecord | null {
    const r = this.db.select().from(schema.exportRecords).where(eq(schema.exportRecords.sessionId, sessionId)).get();
    if (!r) return null;
    const parsed = ExportRecord.safeParse(r);
    return parsed.success ? parsed.data : null;
  }

  // ── Tagebuch ─────────────────────────────────────────────────────────────

  addDiaryEntry(input: WithOptionalId<In<typeof DiaryEntry>>): DiaryEntry {
    const d = DiaryEntry.parse({ ...input, id: input.id ?? randomUUID() });
    this.db.insert(schema.diaryEntries).values(d).run();
    return d;
  }

  listDiaryEntries(sessionId: Id): DiaryEntry[] {
    return this.db
      .select()
      .from(schema.diaryEntries)
      .where(eq(schema.diaryEntries.sessionId, sessionId))
      .orderBy(sql`rowid`) // Reihenfolge des Anlegens
      .all()
      .map((r) => DiaryEntry.parse(r));
  }

  updateDiaryEntry(id: Id, patch: Partial<Omit<DiaryEntry, "id" | "sessionId">>): DiaryEntry {
    const r = this.db.select().from(schema.diaryEntries).where(eq(schema.diaryEntries.id, id)).get();
    if (!r) throw E.notFound({ what: "diaryEntry", id });
    const next = DiaryEntry.parse({ ...r, ...patch });
    this.db.update(schema.diaryEntries).set(next).where(eq(schema.diaryEntries.id, id)).run();
    return next;
  }

  getDiaryEntry(id: Id): DiaryEntry {
    const r = this.db.select().from(schema.diaryEntries).where(eq(schema.diaryEntries.id, id)).get();
    if (!r) throw E.notFound({ what: "diaryEntry", id });
    return DiaryEntry.parse(r);
  }

  deleteDiaryEntry(id: Id): void {
    this.db.delete(schema.diaryEntries).where(eq(schema.diaryEntries.id, id)).run();
  }

  // ── Mitschrift ───────────────────────────────────────────────────────────

  addTranscriptLine(input: WithOptionalId<In<typeof TranscriptLine>>): TranscriptLine {
    const l = TranscriptLine.parse({ ...input, id: input.id ?? randomUUID() });
    this.db.insert(schema.transcriptLines).values(l).run();
    return l;
  }

  /** Alle Zeilen der Quellen eines Einsatzes, je Quelle nach Stelle sortiert. */
  listTranscript(sessionId: Id): TranscriptLine[] {
    return this.db
      .select({ l: schema.transcriptLines })
      .from(schema.transcriptLines)
      .innerJoin(schema.sources, eq(schema.sources.id, schema.transcriptLines.sourceId))
      .where(eq(schema.sources.sessionId, sessionId))
      .orderBy(asc(schema.transcriptLines.sourceId), asc(schema.transcriptLines.atMs))
      .all()
      .map(({ l }) => TranscriptLine.parse(l));
  }

  getTranscriptLine(id: Id): TranscriptLine {
    const r = this.db.select().from(schema.transcriptLines).where(eq(schema.transcriptLines.id, id)).get();
    if (!r) throw E.notFound({ what: "line", id });
    return TranscriptLine.parse(r);
  }

  updateTranscriptLine(id: Id, patch: Partial<Omit<TranscriptLine, "id" | "sourceId">>): TranscriptLine {
    const next = TranscriptLine.parse({ ...this.getTranscriptLine(id), ...patch });
    this.db.update(schema.transcriptLines).set(next).where(eq(schema.transcriptLines.id, id)).run();
    return next;
  }

  deleteTranscriptLine(id: Id): void {
    this.db.delete(schema.transcriptLines).where(eq(schema.transcriptLines.id, id)).run();
  }

  // ── Notizen zu Dateien ──────────────────────────────────────────────────

  addSourceNote(input: WithOptionalId<Omit<In<typeof SourceNote>, "createdAt">> & { createdAt?: string }): SourceNote {
    const n = SourceNote.parse({
      ...input,
      id: input.id ?? randomUUID(),
      createdAt: input.createdAt ?? nowIso(),
    });
    this.db.insert(schema.sourceNotes).values(n).run();
    return n;
  }

  // ── Episoden von Hand ────────────────────────────────────────────────────

  addEpisodeEdit(input: Omit<In<typeof EpisodeEdit>, "id" | "createdAt">): EpisodeEdit {
    const e = EpisodeEdit.parse({ ...input, id: randomUUID(), createdAt: nowIso() });
    this.db.insert(schema.episodeEdits).values(e).run();
    return e;
  }

  /** Anpassungen eines Einsatzes in der Reihenfolge, in der sie gemacht wurden (spätere gelten zuletzt). */
  listEpisodeEdits(sessionId: Id): EpisodeEdit[] {
    return this.db
      .select({ e: schema.episodeEdits })
      .from(schema.episodeEdits)
      .innerJoin(schema.sources, eq(schema.sources.id, schema.episodeEdits.sourceId))
      .where(eq(schema.sources.sessionId, sessionId))
      .orderBy(asc(schema.episodeEdits.createdAt), asc(schema.episodeEdits.id))
      .all()
      .map(({ e }) => EpisodeEdit.parse(e));
  }

  /** Alle Anpassungen von Hand eines Einsatzes verwerfen. */
  clearEpisodeEdits(sessionId: Id): void {
    for (const e of this.listEpisodeEdits(sessionId))
      this.db.delete(schema.episodeEdits).where(eq(schema.episodeEdits.id, e.id)).run();
  }

  // ── Notizen zu Dateien (Fortsetzung) ────────────────────────────────────
  /** Notizen aller Quellen eines Einsatzes: je Quelle erst die ohne Strecke, dann nach Stelle. */
  listSourceNotes(sessionId: Id): SourceNote[] {
    return this.db
      .select({ n: schema.sourceNotes })
      .from(schema.sourceNotes)
      .innerJoin(schema.sources, eq(schema.sources.id, schema.sourceNotes.sourceId))
      .where(eq(schema.sources.sessionId, sessionId))
      .orderBy(asc(schema.sourceNotes.sourceId), asc(schema.sourceNotes.fromMs), asc(schema.sourceNotes.createdAt))
      .all()
      .map(({ n }) => SourceNote.parse(n));
  }

  getSourceNote(id: Id): SourceNote {
    const r = this.db.select().from(schema.sourceNotes).where(eq(schema.sourceNotes.id, id)).get();
    if (!r) throw E.notFound({ what: "note", id });
    return SourceNote.parse(r);
  }

  updateSourceNote(id: Id, patch: Partial<Omit<SourceNote, "id" | "sourceId" | "createdAt">>): SourceNote {
    const next = SourceNote.parse({ ...this.getSourceNote(id), ...patch });
    this.db.update(schema.sourceNotes).set(next).where(eq(schema.sourceNotes.id, id)).run();
    return next;
  }

  deleteSourceNote(id: Id): void {
    this.db.delete(schema.sourceNotes).where(eq(schema.sourceNotes.id, id)).run();
  }

  // ── Alles für die Zeitbestimmung ────────────────────────────────────────

  /** Alles, was `resolveTimeline` (`packages/core/src/resolve.ts`) für einen Einsatz braucht, auf einmal laden. */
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
