/**
 * The record of the last export while an export writes (`apps/desktop/src/main/export/export-record.ts`): what it says
 * is in the folder at every moment, so that a cancelled or crashed export neither looks finished nor loses what may
 * stay.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectExportDefaults, ProjectStore } from "@feldspur/core";
import type { ExportResult } from "@feldspur/media";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const NO_KEYS = { montageVideo: null, documentVariables: null, companionLog: null };

vi.mock("electron", () => ({ app: { getPath: () => "" } }));
const { createExportRecordSaver } = await import("../../../src/main/export/export-record.ts");

describe("the record of an export that writes", () => {
  let store: ProjectStore;
  let parentFolder: string;
  let sessionId: string;
  beforeEach(() => {
    parentFolder = mkdtempSync(join(tmpdir(), "feldspur-record-"));
    store = ProjectStore.open(":memory:");
    sessionId = store.addSession({ title: "Testmarkt", date: "2026-09-14", extra: {} }).id;
  });
  afterEach(() => {
    store.close();
    rmSync(parentFolder, { recursive: true, force: true });
  });

  const startExport = (folder: string) =>
    createExportRecordSaver(store, {
      sessionId,
      folder,
      exportSettings: ProjectExportDefaults.parse({}),
      fingerprint: { version: 1, content: "", originals: {} } as never,
      montageId: "FS-AAAA-BBBB-CCCC",
      montageDurationMs: 60_000,
      newestExportedStepNumber: 0,
    });
  /** A finished export of montage video and session transcript in a folder of this name. */
  const finishExport = (folderName: string) => {
    const folder = join(parentFolder, folderName);
    mkdirSync(folder, { recursive: true });
    for (const fileName of ["Einsatz.mp4", "Einsatz.docx"]) writeFileSync(join(folder, fileName), "x");
    const exportResult = {
      folder,
      files: ["Einsatz.mp4", "Einsatz.docx"],
      reusableFileKeys: { ...NO_KEYS, montageVideo: "video-1" },
      fileStamps: { "Einsatz.mp4": "1:1", "Einsatz.docx": "1:2" },
    } as unknown as ExportResult;
    startExport(folder).saveFinished(exportResult, 90_000);
    return folder;
  };

  it("keeps what the export has not touched yet, and only that", () => {
    // Given: a finished export, and a new one into the same folder
    const folder = finishExport("Einsatz");
    const exportRecordSaver = startExport(folder);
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
    rmSync(join(folder, "Einsatz.mp4"));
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
    const exportRecordSaver = startExport(join(parentFolder, "neu"));
    exportRecordSaver.noteWriting();
    exportRecordSaver.noteFolderState({ files: ["Einsatz.docx"], reusableFileKeys: NO_KEYS, fileStamps: {} });
    // Then
    expect(exportRecordSaver.previousExport).toBeNull();
    expect(store.getExportRecord(sessionId)).toEqual(lastExport);
    // And: what is in the new folder is remembered as unfinished, so the next export can continue there
    expect(store.listExportRecords(sessionId)[0]).toMatchObject({
      folder: join(parentFolder, "neu"),
      files: ["Einsatz.docx"],
      isIncomplete: true,
    });
  });
});
