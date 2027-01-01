/**
 * “Alle Einsätze ausgeben…” (export all sessions, `apps/desktop/src/main/export/scopes/project-export.ts`, issue #209): a project
 * folder with one subfolder per session and a shared LIESMICH. Needs ffmpeg for the test recordings, otherwise skipped.
 */
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { ProjectExportDefaults, ProjectStore } from "@feldspur/core";
import { createPlainDateTimeMs } from "@feldspur/core/time";
import { applyImport, exportSession, scanPaths, setProjectDataset } from "@feldspur/media";
import { afterAll, beforeAll, describe, expect, it, vi } from "vite-plus/test";
import { hasFFmpeg, makeSyncVideo } from "../../../../../packages/media/test/fixtures.ts";
import { openExportWindow } from "../../mock-webcontents.ts";
import { createExportFolder } from "./export-folder.ts";
import { mockPowerSaveBlocker } from "../../power-blocker.ts";

const userData = mkdtempSync(join(tmpdir(), "feldspur-userdata-"));
vi.mock("electron", () => ({
  app: { getPath: () => userData },
  ipcMain: { on: () => {}, handle: () => {} },
  powerSaveBlocker: mockPowerSaveBlocker(),
}));
const { getProjectExportOutcome, isExportRunning } = await import("../../../src/main/export/export-run.ts");
const { runProjectExport } = await import("../../../src/main/export/scopes/project-export.ts");
const { setWindow } = await import("../../../src/main/window/main-window.ts");

describe.skipIf(!hasFFmpeg())("export all sessions", () => {
  let folder: string;
  let callCount = 0;
  const OPTS = ProjectExportDefaults.parse({ video: false, roCrate: false });

  beforeAll(() => {
    folder = mkdtempSync(join(tmpdir(), "feldspur-project-folder-"));
  });
  afterAll(() => {
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    rmSync(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });

  /** A made-up project “Marktstudie” with two sessions, each with its own short video. */
  const createProject = async () => {
    const store = ProjectStore.open(":memory:");
    store.setMeta("project_name", "Marktstudie");
    const raw: string[] = [];
    const ids: string[] = [];
    for (const [index, title] of ["Wochenmarkt", "Flohmarkt"].entries()) {
      const rawFolder = join(folder, `roh-${++callCount}`);
      mkdirSync(rawFolder);
      raw.push(join(rawFolder, "C0001.MP4"));
      makeSyncVideo(raw[index]!, { seconds: 2, creationTime: `2026-09-1${4 + index}T08:18:47.000000Z` });
      const id = store.addSession({ title, date: `2026-09-1${4 + index}`, place: "Südstadt", extra: {} }).id;
      applyImport(store, id, await scanPaths([rawFolder]));
      ids.push(id);
    }
    return { store, ids, raw, out: createExportFolder(folder, `out-${callCount}`) };
  };
  /** Exports the sessions into the folder, with a window that is told of it. */
  const exportAll = (
    store: ProjectStore,
    sessionIds: string[],
    out: string,
    exportSettings: ProjectExportDefaults,
    more: { software?: string; acceptOriginalsSessionIds?: string[] } = {},
  ) =>
    runProjectExport(store, openExportWindow(setWindow).webContents, out, {
      exportSettings,
      sessionIds,
      ...more,
    });
  const getOutcomes = (projectExport: { sessions: { outcome: { outcomeKind: string } }[] }) =>
    projectExport.sessions.map(({ outcome }) => outcome.outcomeKind);

  it("writes one folder per session and above it a LIESMICH with all montage IDs", async () => {
    // Given: two sessions and a title for the dataset
    const { store, ids, out } = await createProject();
    setProjectDataset(store, { title: "Marktgespräche in der Südstadt" });
    const { webContents, exportRuns } = openExportWindow(setWindow);
    // When: both are exported into the project folder, with metadata
    const result = await runProjectExport(store, webContents, out, {
      exportSettings: { ...OPTS, roCrate: true },
      sessionIds: ids,
      software: "Feldspur 0.5.0",
    });
    // Then: the folder is complete, with one subfolder per session
    expect(getOutcomes(result)).toEqual(["written", "written"]);
    expect(result.isComplete).toBe(true);
    expect(readdirSync(out).sort()).toEqual([
      "2026-09-14_Wochenmarkt",
      "2026-09-15_Flohmarkt",
      "LIESMICH.html",
      "ro-crate-metadata.json",
    ]);
    // And: each subfolder is a complete export with its own LIESMICH
    expect(readdirSync(join(out, "2026-09-14_Wochenmarkt"))).toContain("LIESMICH.html");
    // And: the shared LIESMICH names title, both folders and their montage IDs
    const html = readFileSync(join(out, "LIESMICH.html"), "utf8");
    expect(html).toContain("<h1>Marktgespräche in der Südstadt</h1>");
    expect(html).toContain("Eingang: Aufzeichnungen aus 2 Einsätzen (14.09.2026 bis 15.09.2026)");
    expect(html).toContain("Feldspur 0.5.0");
    for (const id of ids) {
      const lastExport = store.getExportRecord(id)!;
      expect(html).toContain(`${basename(lastExport.folder)}/LIESMICH.html`);
      expect(html).toContain(
        readFileSync(join(lastExport.folder, "LIESMICH.html"), "utf8").match(/FS-\w+-\w+-\w+/)![0],
      );
    }
    // And: the metadata list both folders as parts of the dataset
    const crate = JSON.parse(readFileSync(join(out, "ro-crate-metadata.json"), "utf8")) as {
      "@graph": { "@id": string; hasPart?: { "@id": string }[] }[];
    };
    expect(crate["@graph"].find((node) => node["@id"] === "./")!.hasPart!.map((part) => part["@id"])).toEqual([
      "LIESMICH.html",
      "2026-09-14_Wochenmarkt/",
      "2026-09-15_Flohmarkt/",
    ]);
    // And: the UI learned which session was being exported, and the app is free again afterwards
    const exportedIds = exportRuns.flatMap((exportRun) => exportRun?.sessionId ?? []);
    expect([...new Set(exportedIds)]).toEqual(ids);
    expect(exportRuns.at(-1)).toBeNull();
    expect(getProjectExportOutcome()).toEqual(result);
    expect(isExportRunning()).toBe(false);
    store.close();
  });

  it("puts the project file once at the top of the project folder with the originals, not in every session folder", async () => {
    // Given: two sessions
    const { store, ids, out } = await createProject();
    // When: both are exported with originals and project file
    const result = await exportAll(store, ids, out, { ...OPTS, originals: true, roCrate: true });
    // Then: the copy of the project file is at the top level exactly once, and the LIESMICH names it
    expect(result.isComplete).toBe(true);
    expect(result.files).toContain("Marktstudie.feldspur");
    expect(readdirSync(out)).toContain("Marktstudie.feldspur");
    expect(readFileSync(join(out, "LIESMICH.html"), "utf8")).toContain("<code>Marktstudie.feldspur</code>");
    // And: the session folders have their originals, but no project file of their own
    for (const id of ids) {
      const lastExport = store.getExportRecord(id)!;
      expect(lastExport.files.some((file) => file.startsWith("Originale/"))).toBe(true);
      expect(readdirSync(lastExport.folder).filter((fileName) => fileName.endsWith(".feldspur"))).toEqual([]);
    }
    // And: the copy can be opened and contains both sessions
    const exportedStore = ProjectStore.open(join(out, "Marktstudie.feldspur"));
    expect(exportedStore.listSessions()).toHaveLength(2);
    exportedStore.close();
    store.close();
  });

  it("does not export unchanged sessions again", async () => {
    // Given: a project folder with two sessions
    const { store, ids, out } = await createProject();
    await exportAll(store, ids, out, OPTS);
    const getDocxModifiedEpochMs = (id: string) => {
      const lastExport = store.getExportRecord(id)!;
      return statSync(
        join(
          lastExport.folder,
          lastExport.files.find((file) => file.endsWith(".docx"))!,
        ),
      ).mtimeMs;
    };
    const before = ids.map(getDocxModifiedEpochMs);
    // When: exported again after a change to the second session
    store.updateSession(ids[1]!, { place: "Nordstadt" });
    await new Promise((done) => setTimeout(done, 20));
    const result = await exportAll(store, ids, out, OPTS);
    // Then: only the changed session is written again, and the LIESMICH is back
    expect(getOutcomes(result)).toEqual(["unchanged", "written"]);
    expect(getDocxModifiedEpochMs(ids[0]!)).toBe(before[0]);
    expect(getDocxModifiedEpochMs(ids[1]!)).toBeGreaterThan(before[1]!);
    expect(result.isComplete).toBe(true);
    expect(readFileSync(join(out, "LIESMICH.html"), "utf8")).toContain("Nordstadt");
    store.close();
  });

  it("writes the shared LIESMICH only once every selected session is in the folder", async () => {
    // Given: a complete project folder; afterwards a session and its original change
    const { store, ids, raw, out } = await createProject();
    await exportAll(store, ids, out, OPTS);
    store.updateSession(ids[1]!, { place: "Nordstadt" });
    appendFileSync(raw[1]!, "changed");
    // When: exported again
    const held = await exportAll(store, ids, out, OPTS);
    // Then: the check of the originals stops at this session, and the old LIESMICH is gone
    expect(getOutcomes(held)).toEqual(["unchanged", "held"]);
    expect(held.sessions[1]).toMatchObject({ outcome: { blockingOriginalCount: 0, warningOriginalCount: 1 } });
    expect(held.isComplete).toBe(false);
    expect(existsSync(join(out, "LIESMICH.html"))).toBe(false);
    // When: the finding for this session is deliberately overridden
    const done = await exportAll(store, ids, out, OPTS, { acceptOriginalsSessionIds: [ids[1]!] });
    // Then: the folder is complete
    expect(getOutcomes(done)).toEqual(["unchanged", "written"]);
    expect(done.isComplete).toBe(true);
    expect(existsSync(join(out, "LIESMICH.html"))).toBe(true);
    store.close();
  });

  it("skips sessions without a source with a time of day and names folders of earlier runs", async () => {
    // Given: a project folder with two sessions, plus an empty third session
    const { store, ids, out } = await createProject();
    await exportAll(store, ids, out, OPTS);
    const empty = store.addSession({ title: "Leer", date: "2026-09-16", extra: {} }).id;
    // When: only the first and the empty session are selected
    const result = await exportAll(store, [ids[0]!, empty], out, OPTS);
    // Then: the empty one does not count, and the LIESMICH names the folder of the deselected one without describing it
    expect(getOutcomes(result)).toEqual(["unchanged", "empty"]);
    expect(result.sessions[1]).toMatchObject({ outcome: { nothingToExportReason: "noMaterial" } });
    expect(result.isComplete).toBe(true);
    const html = readFileSync(join(out, "LIESMICH.html"), "utf8");
    expect(html).toContain("Ausgabe eines Projekts mit einem Einsatz, 14.09.2026");
    expect(html).toContain("aus einer früheren Ausgabe");
    expect(html).toContain("<code>2026-09-15_Flohmarkt/</code>");
    store.close();
  });

  it("exports no session of which nobody knows the day", async () => {
    // Given: a recording placed only by a typed time, in a session that follows its material
    const { store, ids, out } = await createProject();
    const [sessionId] = ids;
    store.updateSession(sessionId!, { isDateFollowingMaterial: true, isDateUnknown: true });
    const [source] = store.listSources(sessionId!);
    for (const { id } of store.listEvidence(sessionId!)) store.setEvidenceEnabled(id, false);
    store.addEvidence({
      sourceId: source!.id,
      evidenceKind: "manual",
      clock: "reference",
      plainDateTimeMs: createPlainDateTimeMs(2026, 9, 14, 10, 15),
      isDateUnknown: true,
      uncertaintyMs: 1000,
      detail: "",
    });

    // When
    const result = await exportAll(store, [sessionId!], out, OPTS);

    // Then
    expect(result.sessions[0]!.outcome).toEqual({ outcomeKind: "empty", nothingToExportReason: "dateMissing" });
    await expect(exportSession(store, sessionId!, join(out, "einzeln"), { video: false })).rejects.toMatchObject({
      code: "media/export.dateMissing",
    });
    store.close();
  });

  it("remembers as the outcome that the export folder is gone", async () => {
    const { store, ids, out } = await createProject();
    rmSync(out, { recursive: true });
    const outcome = await exportAll(store, ids, out, OPTS);
    expect(outcome.exportFolderError?.code).toMatch(/^media\//);
    expect(getProjectExportOutcome()).toEqual(outcome);
    store.close();
  });

  it("does not overwrite a foreign LIESMICH", async () => {
    // Given: the target folder already holds the LIESMICH of a single session
    const { store, ids, out } = await createProject();
    await exportAll(store, [ids[0]!], out, OPTS);
    const single = store.getExportRecord(ids[0]!)!.folder;
    // When: this folder is to serve as the project folder, Feldspur refuses and leaves the file as it is
    const before = readFileSync(join(single, "LIESMICH.html"), "utf8");
    const refused = await exportAll(store, ids, single, OPTS);
    expect(refused.exportFolderError?.code).toBe("main/project-export.foreignReadme");
    expect(getOutcomes(refused)).toEqual(["pending", "pending"]);
    expect(readFileSync(join(single, "LIESMICH.html"), "utf8")).toBe(before);
    expect(isExportRunning()).toBe(false);
    store.close();
  });
});
