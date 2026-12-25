/**
 * The record of the last export while an export writes (`apps/desktop/src/main/export-record.ts`): what it says lies in
 * the folder at every moment, so that a cancelled or crashed export neither looks finished nor loses what may stay.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectExportDefaults, ProjectStore } from "@feldspur/core";
import type { ExportResult } from "@feldspur/media";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("electron", () => ({ app: { getPath: () => "" } }));
const { createExportRecordSaver } = await import("../src/main/export-record.ts");

const NO_KEYS = { montageVideo: null, documentVariables: null, companionLog: null };

describe("the record of an export that writes", () => {
  let store: ProjectStore;
  let parentDir: string;
  let sessionId: string;
  beforeEach(() => {
    parentDir = mkdtempSync(join(tmpdir(), "feldspur-record-"));
    store = ProjectStore.open(":memory:");
    sessionId = store.addSession({ title: "Testmarkt", date: "2026-09-14", extra: {} }).id;
  });
  afterEach(() => {
    store.close();
    rmSync(parentDir, { recursive: true, force: true });
  });

  const startExport = (dir: string) =>
    createExportRecordSaver(store, {
      sessionId,
      dir,
      settings: ProjectExportDefaults.parse({}),
      fingerprint: { version: 1, content: "", originals: {} } as never,
      montageId: "FS-AAAA-BBBB-CCCC",
      montageDurationMs: 60_000,
      newestExportedStepNumber: 0,
    });
  /** A finished export of montage video and session transcript in the folder `dirName`. */
  const finishExport = (dirName: string) => {
    const dir = join(parentDir, dirName);
    mkdirSync(dir, { recursive: true });
    for (const fileName of ["Einsatz.mp4", "Einsatz.docx"]) writeFileSync(join(dir, fileName), "x");
    const exportResult = {
      dir,
      files: ["Einsatz.mp4", "Einsatz.docx"],
      reusableFileKeys: { ...NO_KEYS, montageVideo: "video-1" },
      fileStamps: { "Einsatz.mp4": "1:1", "Einsatz.docx": "1:2" },
    } as unknown as ExportResult;
    startExport(dir).saveFinished(exportResult, 90_000);
    return dir;
  };

  it("keeps what the export has not touched yet, and only that", () => {
    // Given: a finished export, and a new one into the same folder
    const dir = finishExport("Einsatz");
    const exportRecordSaver = startExport(dir);
    expect(exportRecordSaver.previousExport).toMatchObject({ files: ["Einsatz.mp4", "Einsatz.docx"] });
    // When: it is about to write
    exportRecordSaver.noteWriting();
    // Then: nothing changed yet, but it no longer counts as finished
    expect(store.getExportRecord(sessionId)).toMatchObject({
      isIncomplete: true,
      tookDurationMs: null,
      reusableFileKeys: { montageVideo: "video-1" },
      fileStamps: { "Einsatz.mp4": "1:1", "Einsatz.docx": "1:2" },
    });
    // When: the session transcript is written, and the montage video was taken out of the folder
    rmSync(join(dir, "Einsatz.mp4"));
    exportRecordSaver.noteFolderState({
      files: ["Einsatz.docx"],
      reusableFileKeys: NO_KEYS,
      fileStamps: { "Einsatz.docx": "2:3" },
    });
    // Then: the new stamp counts, and the video is no longer named
    expect(store.getExportRecord(sessionId)).toMatchObject({
      files: ["Einsatz.docx"],
      fileStamps: { "Einsatz.docx": "2:3" },
    });
    expect(store.getExportRecord(sessionId)!.fileStamps).not.toHaveProperty("Einsatz.mp4");
  });

  it("leaves the record of the folder before alone while an export writes into another one", () => {
    // Given
    finishExport("alt");
    const lastExport = store.getExportRecord(sessionId);
    // When: the next one goes elsewhere
    const exportRecordSaver = startExport(join(parentDir, "neu"));
    exportRecordSaver.noteWriting();
    exportRecordSaver.noteFolderState({ files: ["Einsatz.docx"], reusableFileKeys: NO_KEYS, fileStamps: {} });
    // Then
    expect(exportRecordSaver.previousExport).toBeNull();
    expect(store.getExportRecord(sessionId)).toEqual(lastExport);
    // And: what lies in the new folder is remembered as unfinished, so the next export can go on there
    expect(store.listExportRecords(sessionId)[0]).toMatchObject({
      dir: join(parentDir, "neu"),
      files: ["Einsatz.docx"],
      isIncomplete: true,
    });
  });
});
