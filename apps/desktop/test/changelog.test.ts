/**
 * Change log (.csv) in a session's output folder (`apps/desktop/src/main/changelog.ts`) and the German labels of the
 * tables and steps in it (`apps/desktop/src/shared/changelog.ts`).
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectStore } from "@feldspur/core";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { formatSessionChangeLogCsv } from "../src/main/changelog.ts";
import { MIGRATIONS } from "../../../packages/core/src/db/migrations.ts";
import { addLine } from "../src/main/transcript.ts";
import { formatStepLabel, TABLE_LABEL } from "../src/shared/changelog.ts";

let dir: string;
let store: ProjectStore;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "feldspur-log-"));
  store = ProjectStore.create(join(dir, "t.feldspur"), { name: "Test" });
});
afterEach(() => {
  store.close();
  rmSync(dir, { recursive: true, force: true });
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
      kind: "audio",
      fileName: `${title}.m4a`,
      sha256: checksum.padStart(64, "0"),
      durationMs: 600_000,
    });
    return { session, audio };
  });
}

describe("change log in a session's output folder", () => {
  it("contains only changes to this session, including its deleted sources", () => {
    // Given: two sessions, transcribing in both
    const a = seed("Wochenmarkt", "1");
    const b = seed("Flohmarkt", "2");
    store.history.record("Zeile angelegt", () =>
      addLine(store, a.audio.id, { atMediaMs: 1_000, speaker: "", text: "Äpfel" }),
    );
    store.history.record("Zeile angelegt", () =>
      addLine(store, b.audio.id, { atMediaMs: 1_000, speaker: "", text: "Teller" }),
    );
    // And: the source of the first session is deleted afterwards
    store.history.record("Quelle entfernt", () => store.deleteSource(a.audio.id));

    // When: the change log of the first session is created
    const csv = formatSessionChangeLogCsv(store.history, a.session.id);

    // Then: it contains the session, its line and the deletion, but nothing from the other session
    expect(csv).toContain("Wochenmarkt");
    expect(csv).toContain("Äpfel");
    expect(csv).toContain("Quelle entfernt");
    expect(csv).not.toContain("Flohmarkt");
    expect(csv).not.toContain("Teller");
  });
});

describe("labels in the change log", () => {
  it("every table of the project file has a German name, except caches and the log itself", () => {
    const tables = [...MIGRATIONS.join("\n").matchAll(/CREATE TABLE (?:IF NOT EXISTS )?(\w+)/g)].map((m) => m[1]!);
    const without = new Set(["audio_analysis", "export_records", "change_log"]);
    expect(tables.filter((t) => !without.has(t) && !(t in TABLE_LABEL))).toEqual([]);
    expect(Object.keys(TABLE_LABEL).filter((t) => !tables.includes(t))).toEqual([]);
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
