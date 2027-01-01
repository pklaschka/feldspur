/**
 * Moving files into another session (`apps/desktop/src/main/session/session-move.ts`) and the hint that leads there:
 * new files that fall on another day (`otherDates` in `import-tally.ts`). Checked against the main process, without UI.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectStore } from "@feldspur/core";
import { getDayStartPlainDateTimeMs } from "@feldspur/core/time";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { findOtherDates } from "../../src/main/material/import-tally.ts";
import { moveSourcesToSession } from "../../src/main/session/session-move.ts";
import { getSessionView } from "../../src/main/view/view.ts";

const HOUR = 3_600_000;

let folder: string;
let store: ProjectStore;
let shaCount = 0;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "feldspur-move-"));
  store = ProjectStore.create(join(folder, "t.feldspur"), { projectName: "Test" });
});
afterEach(() => {
  store.close();
  rmSync(folder, { recursive: true, force: true });
});

describe("otherDates", () => {
  it("names the new files of another day, by day", () => {
    const { session, a1, b1, b2 } = seed();
    const sources = getSessionView(store, session.id).sources;
    expect(findOtherDates(sources, new Set([a1.id, b1.id, b2.id]), session.date)).toEqual([
      { plainDateString: "2026-09-15", sourceIds: [b1.id, b2.id] },
    ]);
  });

  it("stays silent about files that were there before and about files without a time", () => {
    const { session, a1, page } = seed();
    const sources = getSessionView(store, session.id).sources;
    expect(findOtherDates(sources, new Set([a1.id, page.id]), session.date)).toEqual([]);
  });
});

describe("moveSourcesToSession", () => {
  it("creates a session on the day of the files and takes place and time zone along", () => {
    const { session, b1, b2 } = seed();
    const { fromSessionId, toSessionId } = moveSourcesToSession(store, [b1.id, b2.id], { newTitle: " Zweiter Tag " });
    expect(fromSessionId).toBe(session.id);
    expect(store.getSession(toSessionId)).toMatchObject({
      title: "Zweiter Tag",
      date: "2026-09-15",
      place: "Marktplatz",
    });
    expect(store.listSources(toSessionId).map((source) => source.fileName)).toEqual(["REC003.WAV", "REC004.WAV"]);
    expect(store.listSources(fromSessionId)).toHaveLength(3);
  });

  it("numbers the files anew and gives the target a device of its own that is no reference clock", () => {
    const { rec, b1, b2 } = seed();
    const { toSessionId } = moveSourcesToSession(store, [b1.id, b2.id], { newTitle: "Zweiter Tag" });
    expect(store.listSources(toSessionId).map((source) => source.label)).toEqual(["A-01", "A-02"]);
    const [device] = store.listDevices(toSessionId);
    expect(device).toMatchObject({ label: "Rekorder", matchKey: "zoom", isReference: false, offsetBasis: "unknown" });
    expect(device!.id).not.toBe(rec.id);
    expect(store.getDevice(rec.id).isReference).toBe(true);
  });

  it("uses the device that already matches in the target and drops a device left empty", () => {
    const { session, rec, a1, a2, b1, b2 } = seed();
    const other = store.addSession({ title: "Zweiter Tag", date: "2026-09-15", place: "", extra: {} });
    const there = store.addDevice({ sessionId: other.id, label: "ZOOM", matchKey: "zoom" });
    moveSourcesToSession(store, [a1.id, a2.id, b1.id, b2.id], other.id);
    expect(store.listSources(other.id).every((source) => source.deviceId === there.id)).toBe(true);
    expect(store.listDevices(session.id).map((device) => device.id)).not.toContain(rec.id);
  });

  it("keeps time evidence, moves anchors between moved files and cuts those to files that stay", () => {
    const { session, a1, b1, b2 } = seed();
    const createSide = (sourceId: string) => ({ sourceId, atMediaMs: 0 });
    const anchor = { sessionId: session.id, kind: "manual" as const, uncertaintyMs: 100 };
    store.addAnchor({ ...anchor, a: createSide(b1.id), b: createSide(b2.id) });
    store.addAnchor({ ...anchor, a: createSide(a1.id), b: createSide(b1.id) });
    const { toSessionId } = moveSourcesToSession(store, [b1.id, b2.id], { newTitle: "Zweiter Tag" });
    expect(store.listAnchors(toSessionId)).toHaveLength(1);
    expect(store.listAnchors(session.id)).toHaveLength(0);
    expect(store.listEvidence(toSessionId)).toHaveLength(2);
  });

  it("cuts the link toSessionId a follow-up recording that stays", () => {
    const { a2, b1, b2 } = seed();
    store.updateSource(b1.id, { continuesSourceId: a2.id });
    store.updateSource(b2.id, { continuesSourceId: b1.id });
    moveSourcesToSession(store, [b1.id, b2.id], { newTitle: "Zweiter Tag" });
    expect(store.getSource(b1.id).continuesSourceId).toBeNull();
    expect(store.getSource(b2.id).continuesSourceId).toBe(b1.id);
  });

  it("takes a page's further images and its diary entries along", () => {
    const { session, book, page } = seed();
    const base = { sessionId: session.id, originalPath: "/x", sizeBytes: 1, metadata: {} };
    const part = store.addSource({
      ...base,
      deviceId: book.id,
      sourceKind: "diary",
      fileName: "S1b.jpg",
      sha256: createNextSha256(),
      durationMs: null,
    });
    store.updateSource(part.id, { mainImageId: page.id });
    const frame = { sourceId: page.id, x: 0, y: 0, width: 1, height: 1 };
    const diaryEntry = store.addDiaryEntry({
      sessionId: session.id,
      frames: [frame],
      notedAtPlainDateTimeMs: null,
      lookbackMs: null,
    });
    const { toSessionId } = moveSourcesToSession(store, [page.id], { newTitle: "Zweiter Tag" });
    expect(
      store
        .listSources(toSessionId)
        .map((source) => source.fileName)
        .toSorted(),
    ).toEqual(["S1.jpg", "S1b.jpg"]);
    expect(store.listDiaryEntries(toSessionId).map((moved) => moved.id)).toEqual([diaryEntry.id]);
    expect(store.listDiaryEntries(session.id)).toEqual([]);
  });

  it("refuses the session the files are in, a missing name and a file the target already holds", () => {
    const { session, a1, b1 } = seed();
    expect(() => moveSourcesToSession(store, [b1.id], session.id)).toThrow(/sameSession/);
    expect(() => moveSourcesToSession(store, [b1.id], { newTitle: "  " })).toThrow(/titleMissing/);
    const other = store.addSession({ title: "Zweiter Tag", date: "2026-09-15", place: "", extra: {} });
    store.addSource({
      sessionId: other.id,
      originalPath: "/y",
      sizeBytes: 1,
      metadata: {},
      sourceKind: "audio",
      fileName: "KOPIE.WAV",
      sha256: a1.sha256,
      deviceId: null,
      durationMs: HOUR,
    });
    expect(() => moveSourcesToSession(store, [a1.id, b1.id], other.id)).toThrow(/alreadyThere/);
    expect(store.listSources(session.id)).toHaveLength(5);
  });

  it("comes back whole with one undo", () => {
    const { session, b1, b2 } = seed();
    store.history.record("Dateien in anderen Einsatz gelegt", () =>
      moveSourcesToSession(store, [b1.id, b2.id], { newTitle: "Zweiter Tag" }),
    );
    expect(store.listSessions()).toHaveLength(2);
    store.history.undo();
    expect(store.listSessions()).toHaveLength(1);
    expect(store.listSources(session.id).map((source) => source.label)).toContain("A-04");
  });
});

/** Made-up session of 14.09.: a recorder (reference) with two files of that day and one of the next, a diary page. */
function seed() {
  const session = store.addSession({ title: "Markt", date: "2026-09-14", place: "Marktplatz", extra: {} });
  const rec = store.addDevice({
    sessionId: session.id,
    label: "Rekorder",
    matchKey: "zoom",
    isReference: true,
    offsetBasis: "reference",
  });
  const book = store.addDevice({ sessionId: session.id, label: "Tagebuch" });
  const base = { sessionId: session.id, originalPath: "/x", sizeBytes: 1, metadata: {} };
  const addAudio = (fileName: string, day: string, hour: number) => {
    const source = store.addSource({
      ...base,
      deviceId: rec.id,
      sourceKind: "audio",
      fileName,
      sha256: createNextSha256(),
      durationMs: HOUR,
    });
    store.addEvidence({
      sourceId: source.id,
      evidenceKind: "metadata",
      clock: "device",
      plainDateTimeMs: getDayStartPlainDateTimeMs(day) + hour * HOUR,
      uncertaintyMs: 1000,
      detail: "",
    });
    return source;
  };
  const a1 = addAudio("REC001.WAV", "2026-09-14", 10);
  const a2 = addAudio("REC002.WAV", "2026-09-14", 11);
  const b1 = addAudio("REC003.WAV", "2026-09-15", 9);
  const b2 = addAudio("REC004.WAV", "2026-09-15", 10);
  const page = store.addSource({
    ...base,
    deviceId: book.id,
    sourceKind: "diary",
    fileName: "S1.jpg",
    sha256: createNextSha256(),
    durationMs: null,
  });
  return { session, rec, book, a1, a2, b1, b2, page };
}

function createNextSha256() {
  return (++shaCount).toString(16).padStart(64, "0");
}
