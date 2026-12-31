/**
 * Change log (`apps/desktop/src/main/project/changelog.ts`): the pages the UI shows, with their sessions and narrowed by
 * session and search, the .csv in a session's export folder, and the German labels of the tables and steps in it
 * (`apps/desktop/src/shared/changelog.ts`).
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type BackupInfo, ProjectStore } from "@feldspur/core";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import {
  formatChangeLogCsv,
  formatSessionChangeLogCsv,
  getBackupChangeSummaries,
  getChangeLogSteps,
} from "../../../src/main/project/changelog.ts";
import { MIGRATIONS } from "../../../../../packages/core/src/db/migrations.ts";
import { addTranscriptLine } from "../../../src/main/session/recording-transcript.ts";
import { formatStepLabel, TABLE_LABEL } from "../../../src/shared/changelog.ts";

let folder: string;
let store: ProjectStore;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "feldspur-log-"));
  store = ProjectStore.create(join(folder, "t.feldspur"), { projectName: "Test" });
});
afterEach(() => {
  store.close();
  rmSync(folder, { recursive: true, force: true });
});

describe("change log in a session's export folder", () => {
  it("contains only changes to this session, including its deleted sources", () => {
    // Given: two sessions, transcribing in both
    const weeklyMarket = seed("Wochenmarkt", "1");
    const fleaMarket = seed("Flohmarkt", "2");
    store.history.record("Zeile angelegt", () =>
      addTranscriptLine(store, weeklyMarket.audio.id, { atMediaMs: 1_000, speaker: "", text: "Äpfel" }),
    );
    store.history.record("Zeile angelegt", () =>
      addTranscriptLine(store, fleaMarket.audio.id, { atMediaMs: 1_000, speaker: "", text: "Teller" }),
    );
    // And: the source of the first session is deleted afterwards
    store.history.record("Quelle entfernt", () => store.deleteSource(weeklyMarket.audio.id));

    // When: the change log of the first session is created
    const csv = formatSessionChangeLogCsv(store.history, weeklyMarket.session.id);

    // Then: it contains the session, its line and the deletion, but nothing from the other session
    expect(csv).toContain("Wochenmarkt");
    expect(csv).toContain("Äpfel");
    expect(csv).toContain("Quelle entfernt");
    expect(csv).not.toContain("Flohmarkt");
    expect(csv).not.toContain("Teller");
  });

  it("names of an original only the last folder and the file, not the folders of the computer", () => {
    // Given: a source collected from a user's folder, then found again on another drive
    const { session, audio } = seed("Wochenmarkt", "1");
    store.history.record("Original gesucht", () =>
      store.updateSource(audio.id, { originalPath: "/Users/mara/Feld/Rekorder/ZOOM0004.WAV" }),
    );
    store.history.record("Original gesucht", () =>
      store.updateSource(audio.id, { originalPath: "E:\\Sicherung mara\\Rekorder 2\\ZOOM0004.WAV" }),
    );
    // When
    const exportedCsv = formatSessionChangeLogCsv(store.history, session.id);
    // Then
    expect(exportedCsv).toContain("original_path;Rekorder/ZOOM0004.WAV;Rekorder 2/ZOOM0004.WAV");
    expect(exportedCsv).not.toContain("mara");
    // And: the change log of the whole project, which the person saves for themselves, keeps the paths
    expect(formatChangeLogCsv(store.history)).toContain("/Users/mara/Feld/Rekorder/ZOOM0004.WAV");
  });
});

describe("change log in the UI", () => {
  /** Two sessions with a line each, the first one's source deleted, and a step on the whole project. */
  function seedLog() {
    const weeklyMarket = seed("Wochenmarkt", "1");
    const fleaMarket = seed("Flohmarkt", "2");
    store.history.record("Zeile angelegt", () =>
      addTranscriptLine(store, weeklyMarket.audio.id, { atMediaMs: 1_000, speaker: "", text: "Äpfel" }),
    );
    store.history.record("Zeile angelegt", () =>
      addTranscriptLine(store, fleaMarket.audio.id, { atMediaMs: 1_000, speaker: "", text: "Teller" }),
    );
    store.history.record("Quelle entfernt", () => store.deleteSource(weeklyMarket.audio.id));
    store.history.record("Person hinzugefügt", () => store.addPerson({ name: "Testperson A" }));
    return { weeklyMarket, fleaMarket };
  }
  const getLabels = (steps: { label: string | null }[]) => steps.map((step) => step.label);

  it("names the sessions of every step, also those of a deleted source, and none for the project or its creation", () => {
    // Given
    const { weeklyMarket, fleaMarket } = seedLog();
    // When
    const steps = getChangeLogSteps(store, { limit: 50 });
    // Then
    expect(steps.map((step) => [step.label, step.sessionIds])).toEqual([
      ["Person hinzugefügt", []],
      ["Quelle entfernt", [weeklyMarket.session.id]],
      ["Zeile angelegt", [fleaMarket.session.id]],
      ["Zeile angelegt", [weeklyMarket.session.id]],
      ["Flohmarkt angelegt", [fleaMarket.session.id]],
      ["Wochenmarkt angelegt", [weeklyMarket.session.id]],
      [null, []],
    ]);
  });

  it.each`
    filter                                                            | labels
    ${"the first session"}                                            | ${["Quelle entfernt", "Zeile angelegt", "Wochenmarkt angelegt"]}
    ${"the search “äpfel” (also in the lines a deletion took along)"} | ${["Quelle entfernt", "Zeile angelegt"]}
    ${"the search “Person”"}                                          | ${["Person hinzugefügt"]}
    ${"the second session and “äpfel”"}                               | ${[]}
  `("narrowed to $filter, it lists $labels", ({ filter, labels }) => {
    const { weeklyMarket, fleaMarket } = seedLog();
    const request = {
      "the first session": { sessionId: weeklyMarket.session.id },
      "the search “äpfel” (also in the lines a deletion took along)": { query: "äpfel" },
      "the search “Person”": { query: "Person" },
      "the second session and “äpfel”": { sessionId: fleaMarket.session.id, query: "äpfel" },
    }[filter as string];
    expect(getLabels(getChangeLogSteps(store, { limit: 50, ...request }))).toEqual(labels);
  });

  it("fills a narrowed page from further back, and the next page starts before its oldest step", () => {
    // Given
    const { weeklyMarket } = seedLog();
    // When
    const firstPage = getChangeLogSteps(store, { limit: 2, sessionId: weeklyMarket.session.id });
    const nextPage = getChangeLogSteps(store, {
      limit: 2,
      sessionId: weeklyMarket.session.id,
      before: firstPage.at(-1)!.stepNumber,
    });
    // Then
    expect(getLabels(firstPage)).toEqual(["Quelle entfernt", "Zeile angelegt"]);
    expect(getLabels(nextPage)).toEqual(["Wochenmarkt angelegt"]);
  });
});

describe("newest changes per backup", () => {
  /** A backup in the list, written at the moment of a logged step (ISO, UTC). */
  const createBackupAt = (createdAt: string): BackupInfo => ({
    path: `/Sicherungen/${createdAt}.feldspur`,
    fileName: `${createdAt}.feldspur`,
    kind: "automatic",
    createdAt,
    size: 1,
  });

  /**
   * Lets the clock move on, so the next step is logged at a later moment than the one before. SQLite writes that moment,
   * and its clock moves only every 15.6 ms on Windows: the wait spans at least two of those ticks.
   */
  const waitForNextMoment = () => new Promise((resolve) => setTimeout(resolve, 40));

  it("counts the steps since the backup before it and hands over the newest, by time alone", async () => {
    // Given: a session, two lines and a person, and backups right after the session, after the lines and at the end
    seed("Wochenmarkt", "1");
    const audio = store.listSources(store.listSessions()[0]!.id)[0]!;
    for (const text of ["Äpfel", "Birnen"]) {
      await waitForNextMoment();
      store.history.record("Zeile angelegt", () =>
        addTranscriptLine(store, audio.id, { atMediaMs: 1_000, speaker: "", text }),
      );
    }
    await waitForNextMoment();
    store.history.record("Person hinzugefügt", () => store.addPerson({ name: "Testperson A" }));
    const stepTimes = store.history.getLoggedStepTimes().map((stepTime) => stepTime.at);
    const backups = [stepTimes.at(-1)!, stepTimes.at(-2)!, stepTimes.at(-4)!].map(createBackupAt);
    // When
    const listed = getBackupChangeSummaries(store.history, backups);
    // Then: the newest holds the person, the one before it both lines, the oldest no count of its own
    expect(listed.map((changeSummary) => [changeSummary.stepCount, changeSummary.newestStep?.label])).toEqual([
      [1, "Person hinzugefügt"],
      [2, "Zeile angelegt"],
      [null, "Wochenmarkt angelegt"],
    ]);
    expect(listed[1]!.newestStep?.changes).toEqual([
      expect.objectContaining({ table: "transcript_lines", after: expect.objectContaining({ text: "Birnen" }) }),
    ]);
  });

  it("knows no newest step for a backup older than the change log, and nothing new in one that follows", () => {
    // Given
    const backups = ["2020-01-01T10:00:00Z", "2020-01-01T09:00:00Z"].map(createBackupAt);
    // When
    const listed = getBackupChangeSummaries(store.history, backups);
    // Then
    expect(listed).toEqual([
      { stepCount: 0, newestStep: null },
      { stepCount: null, newestStep: null },
    ]);
  });
});

describe("labels in the change log", () => {
  it("every table of the project file has a German name, except caches and the log itself", () => {
    const migrationsSQL = MIGRATIONS.join("\n");
    const getTableNames = (pattern: RegExp) => [...migrationsSQL.matchAll(pattern)].map((tableMatch) => tableMatch[1]!);
    // A migration that rebuilds a table creates it under a name it gives up again within the same stage.
    const renamedTables = new Set(getTableNames(/ALTER TABLE (\w+) RENAME TO/g));
    const tables = getTableNames(/CREATE TABLE (?:IF NOT EXISTS )?(\w+)/g).filter((table) => !renamedTables.has(table));
    const without = new Set(["audio_analysis", "export_records", "scan_page_counts", "change_log"]);
    expect(tables.filter((table) => !without.has(table) && !(table in TABLE_LABEL))).toEqual([]);
    expect(Object.keys(TABLE_LABEL).filter((table) => !tables.includes(table))).toEqual([]);
  });

  const change = (table: string) => ({ table, op: "insert" as const, rowKey: "1", before: null, after: {} });
  it.each`
    scenario                       | label               | tables                                     | name
    ${"with its own label"}        | ${"Zeile gelöscht"} | ${["transcript_lines"]}                    | ${"Zeile gelöscht"}
    ${"from collecting"}           | ${null}             | ${["devices", "sources", "time_evidence"]} | ${"Dateien eingesammelt"}
    ${"from the audio sync"}       | ${null}             | ${["sync_anchors"]}                        | ${"Anker vorgeschlagen"}
    ${"otherwise without a label"} | ${null}             | ${["sessions"]}                            | ${"Automatisch geändert"}
  `("a step $scenario is called “$name”", ({ label, tables, name }) => {
    expect(formatStepLabel({ label, changes: (tables as string[]).map(change) })).toBe(name);
  });
});

/** Made-up session with a recorder and one audio recording, as one step in the history. */
function seed(title: string, checksum: string) {
  return store.history.record(`${title} angelegt`, () => {
    const session = store.addSession({ title, date: "2026-09-14", place: "", extra: {} });
    const rec = store.addDevice({
      sessionId: session.id,
      label: "Rekorder",
      isReference: true,
      offsetBasis: "reference",
    });
    const audio = store.addSource({
      sessionId: session.id,
      deviceId: rec.id,
      originalPath: "/x",
      sizeBytes: 1,
      metadata: {},
      sourceKind: "audio",
      fileName: `${title}.m4a`,
      sha256: checksum.padStart(64, "0"),
      durationMs: 600_000,
    });
    return { session, audio };
  });
}
