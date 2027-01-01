/**
 * State of an export across restarts (`packages/media/src/export/last-export/export-state.ts`, issue #72): when does an export count
 * as outdated, and with what reason?
 */
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectStore, type ExportSettings } from "@feldspur/core";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { applyImport, scanPaths } from "../../src/import/import.ts";
import { hasFFmpeg, makePhoto } from "../fixtures.ts";
import {
  compareExport,
  FINGERPRINT_VERSION,
  getExportFingerprint,
  getSettingChanges,
} from "../../src/export/last-export/export-state.ts";

const SETTINGS: ExportSettings = {
  video: true,
  resolve: false,
  mixAudio: true,
  realtime: true,
  deviceTracks: true,
  viewer: true,
  readme: true,
  changeLog: true,
  manifest: true,
  roCrate: false,
  originals: false,
  videoHeight: 720,
  videoFps: 25,
  videoQuality: "balanced",
};

describe("Settings compared", () => {
  it("names only what differs", () => {
    // Same settings: no difference; only without video: exactly this one
    expect(getSettingChanges(SETTINGS, SETTINGS)).toEqual([]);
    expect(getSettingChanges(SETTINGS, { ...SETTINGS, video: false })).toEqual([
      { staleReasonKind: "settingChanged", settingKey: "video", before: true, now: false },
    ]);
  });

  it("reads an older export without device tracks as “without”", () => {
    // Given: an older export did not yet know the setting “Gerätespuren” (device tracks)
    const { deviceTracks: _d, ...older } = SETTINGS;
    // Then: it counts as “without”, compared with “with” and with “without”
    expect(getSettingChanges(older as ExportSettings, SETTINGS)).toEqual([
      { staleReasonKind: "settingChanged", settingKey: "deviceTracks", before: false, now: true },
    ]);
    expect(getSettingChanges(older as ExportSettings, { ...SETTINGS, deviceTracks: false })).toEqual([]);
  });

  it("names a different resolution, frame rate or quality of the video with both values", () => {
    expect(getSettingChanges(SETTINGS, { ...SETTINGS, videoHeight: 360, videoFps: 10 })).toEqual([
      { staleReasonKind: "settingChanged", settingKey: "videoHeight", before: 720, now: 360 },
      { staleReasonKind: "settingChanged", settingKey: "videoFps", before: 25, now: 10 },
    ]);
  });

  it("reads an export from before the format choice as 1280 × 720 at 25 frames/s", () => {
    const { videoHeight: _h, videoFps: _f, videoQuality: _q, ...older } = SETTINGS;
    expect(getSettingChanges(older as ExportSettings, SETTINGS)).toEqual([]);
    expect(getSettingChanges(older as ExportSettings, { ...SETTINGS, videoFps: 30 })).toEqual([
      { staleReasonKind: "settingChanged", settingKey: "videoFps", before: 25, now: 30 },
    ]);
  });

  it("names the device tracks only if a video is included then and now, since they are tracks of the video", () => {
    expect(getSettingChanges(SETTINGS, { ...SETTINGS, video: false, deviceTracks: false })).toEqual([
      { staleReasonKind: "settingChanged", settingKey: "video", before: true, now: false },
    ]);
  });

  it("compares the format only if a video is included then and now", () => {
    const without = { ...SETTINGS, video: false };
    expect(getSettingChanges(without, { ...without, videoHeight: 1080 })).toEqual([]);
  });
});

describe.skipIf(!hasFFmpeg())("Export state across restarts", () => {
  let folder: string;
  let raw: string;
  let out: string;
  let path: string;
  let store: ProjectStore;
  let sessionId: string;

  /** As the app stores it after an export. */
  const saveLastExport = (exportSettings = SETTINGS) =>
    store.saveExportRecord({
      sessionId,
      exportedAt: new Date().toISOString(),
      folder: out,
      files: ["Feldtag.docx", "Feldtag_Begleitprotokoll.csv"],
      durationMs: 1000,
      exportSettings,
      fingerprint: getExportFingerprint(store, sessionId, exportSettings),
    });
  const getStatus = (settings = SETTINGS) => compareExport(store, store.getExportRecord(sessionId)!, settings);
  /** Close and reopen the project, as on a restart of the app. */
  const restart = () => {
    store.close();
    store = ProjectStore.open(path);
  };

  beforeEach(async () => {
    folder = mkdtempSync(join(tmpdir(), "feldspur-export-state-"));
    raw = join(folder, "roh");
    out = join(folder, "out");
    mkdirSync(raw);
    mkdirSync(out);
    makePhoto(join(raw, "IMG_20260914_101630.jpg"), "0x8a4fbf");
    makePhoto(join(raw, "IMG_20260914_102000.jpg"), "0x2f6b3a");
    for (const fileName of ["Feldtag.docx", "Feldtag_Begleitprotokoll.csv"]) writeFileSync(join(out, fileName), "x");
    path = join(folder, "Projekt.feldspur");
    store = ProjectStore.create(path, { projectName: "Test" });
    sessionId = store.addSession({ title: "Testmarkt", date: "2026-09-14" }).id;
    applyImport(store, sessionId, await scanPaths([raw]));
  });
  afterEach(() => {
    store.close();
    rmSync(folder, { recursive: true, force: true });
  });

  it("unchanged data and the same settings stay current after the restart", () => {
    // Given: an export is stored
    saveLastExport();
    // When: the app restarts
    restart();
    // Then: the export is current, no file is missing
    expect(getStatus()).toMatchObject({ staleReasons: [], missingFileNames: [] });
  });

  it("a change to the session makes the export outdated even after the restart", () => {
    // Given: an export is stored, the app restarted
    saveLastExport();
    restart();
    // When: the place is changed and the app restarted again
    store.updateSession(sessionId, { place: "Marktplatz" });
    restart();
    // Then: the export is outdated (content)
    expect(getStatus().staleReasons.map((staleReason) => staleReason.staleReasonKind)).toEqual(["contentChanged"]);
  });

  it("once undone it is current again", () => {
    // Given: an export is stored
    saveLastExport();
    // When: the place is changed, then it is outdated
    store.history.record("Ort", () => store.updateSession(sessionId, { place: "Marktplatz" }));
    expect(getStatus().staleReasons).toHaveLength(1);
    // When: that is undone, then it is current again
    store.history.undo();
    expect(getStatus().staleReasons).toEqual([]);
  });

  it("typing up and reading marks are work state and leave it current", () => {
    // Given: an entry and an imported line are part of the stored export
    const [photo] = store.listSources(sessionId);
    const diaryEntry = store.addDiaryEntry({
      sessionId,
      notedAtPlainDateTimeMs: null,
      fullText: "Karte",
      diaryEntryMode: "full",
    });
    const line = store.addTranscriptLine({ sourceId: photo!.id, atMediaMs: 0, text: "Ja.", isUnreadImport: true });
    saveLastExport();
    // When: the entry counts as typed up and the line as read
    store.updateDiaryEntry(diaryEntry.id, { isTranscribed: true });
    store.markTranscriptLinesRead([line.id]);
    // Then: the export still matches
    expect(getStatus().staleReasons).toEqual([]);
  });

  it("different settings count as outdated", () => {
    // Given: an export with montage video
    saveLastExport();
    // When: it is now to be exported without montage video
    const exportStatus = getStatus({ ...SETTINGS, video: false });
    // Then: it is outdated and the difference is named
    expect(exportStatus.staleReasons).toEqual([
      { staleReasonKind: "settingChanged", settingKey: "video", before: true, now: false },
    ]);
  });

  it("names changed and missing originals with short labels", () => {
    // Given: an export is stored
    saveLastExport();
    // When: one original is changed and one deleted
    const [changedSource, deletedSource] = store.listSources(sessionId);
    appendFileSync(changedSource!.originalPath, "changed");
    unlinkSync(deletedSource!.originalPath);
    const exportStatus = getStatus();
    // Then: both are named with short labels
    expect(exportStatus.staleReasons).toEqual([
      { staleReasonKind: "originalsChanged", sourceLabels: [changedSource!.label] },
      { staleReasonKind: "originalsMissing", sourceLabels: [deletedSource!.label] },
    ]);
  });

  it("a new source makes the export outdated", async () => {
    // Given: an export is stored
    saveLastExport();
    // When: another photo is collected
    makePhoto(join(raw, "IMG_20260914_103000.jpg"), "0x112233");
    applyImport(store, sessionId, await scanPaths([join(raw, "IMG_20260914_103000.jpg")]));
    const staleReasonKinds = getStatus().staleReasons.map((staleReason) => staleReason.staleReasonKind);
    // Then: it is outdated (content and sources)
    expect(staleReasonKinds).toContain("contentChanged");
    expect(staleReasonKinds).toContain("sourcesAddedOrRemoved");
  });

  it("a fingerprint from an older version never counts as current", () => {
    // Given: an export with the fingerprint of an older Feldspur version
    const lastExport = saveLastExport();
    store.saveExportRecord({
      ...lastExport,
      fingerprint: { ...lastExport.fingerprint, version: FINGERPRINT_VERSION - 1 },
    });
    // Then: it counts as outdated (version)
    expect(getStatus().staleReasons.map((staleReason) => staleReason.staleReasonKind)).toEqual(["olderVersion"]);
  });

  it("an export that was not finished never counts as current", () => {
    // Given: an export whose files match, but which ended early
    store.saveExportRecord({ ...saveLastExport(), isIncomplete: true });
    // Then: the record says so, also after the restart
    restart();
    expect(getStatus().staleReasons).toEqual([{ staleReasonKind: "incomplete" }]);
  });

  it("reports files missing in the session's export folder", () => {
    // Given: an export is stored
    saveLastExport();
    // When: the .docx in the session's export folder is deleted
    unlinkSync(join(out, "Feldtag.docx"));
    // Then: it is reported as missing, the content stays current
    expect(getStatus()).toMatchObject({ staleReasons: [], missingFileNames: ["Feldtag.docx"] });
  });
});
