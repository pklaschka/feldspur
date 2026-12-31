/**
 * The last moments before and after a file of an export gets its name (`ExportFolder.claim` and `finish` in
 * `packages/media/src/export/folder/export-folder.ts`): what the person saves then is still theirs.
 */
import { mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { ExportFolder, type ExportFolderOptions } from "../../../src/export/folder/export-folder.ts";
import { FILE_NAME_BY_EXPORT_FILE_KIND } from "../../../src/export/export-names.ts";
import { getFileStampText } from "../../../src/export/last-export/export-keep.ts";
import { getPartFilePath } from "../../../src/export/writing/export-write.ts";

const CHANGE_LOG_NAME = FILE_NAME_BY_EXPORT_FILE_KIND.changeLog("Tag");

describe("A file saved in the moment an export puts its own in the same place", () => {
  let folder: string;
  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "feldspur-stamps-"));
  });
  afterEach(() => rmSync(folder, { recursive: true, force: true }));

  const createFolder = (options: Partial<ExportFolderOptions> = {}) =>
    new ExportFolder({
      folder,
      exportNames: {
        base: "Tag",
        fileNamesByExportFileKind: new Map([["changeLog", [CHANGE_LOG_NAME]]]),
        copies: [],
        projectFileName: null,
      },
      reusableFileKeys: { montageVideo: null, documentVariables: null, companionLog: null },
      ownFileNames: [],
      lastExportState: undefined,
      vouchedFileStamps: new Map(),
      onFiles: undefined,
      onFolderStateChange: undefined,
      abortSignal: undefined,
      ...options,
    });

  it("stops the export if it is saved while the claim is noted in the project file", () => {
    // Given: the change log of the last export, and the new one complete under its part name
    const path = join(folder, CHANGE_LOG_NAME);
    writeFileSync(path, "Zeit;Was\r\n");
    writeFileSync(getPartFilePath(path), "Zeit;Was\r\nneu\r\n");
    const lastExportState = {
      files: [CHANGE_LOG_NAME],
      reusableFileKeys: { montageVideo: null, documentVariables: null, companionLog: null },
      fileStamps: { [CHANGE_LOG_NAME]: getFileStampText(path) },
    };
    // When: the person saves the old one while the project file is written
    const exportFolder = createFolder({
      ownFileNames: [CHANGE_LOG_NAME],
      lastExportState,
      onFolderStateChange: () => writeFileSync(path, "Zeit;Was\r\nmeine Zeile\r\n"),
    });
    // Then
    expect(() => exportFolder.claim(CHANGE_LOG_NAME)).toThrow("media/export.changedFileInFolder");
    // And: once the export has ended there, the file has the stamp of the last export again and still counts as changed
    exportFolder.endEarly(false);
    expect(exportFolder.getFolderState().fileStamps).toEqual(lastExportState.fileStamps);
    expect(exportFolder.isChanged(CHANGE_LOG_NAME)).toBe(true);
  });

  it("counts as changed if it is saved right after the new file got its name: its stamp is the one it was written with", () => {
    // Given: the change log lies complete under its part name, and gets its name
    const exportFolder = createFolder();
    const path = join(folder, CHANGE_LOG_NAME);
    writeFileSync(getPartFilePath(path), "Zeit;Was\r\n");
    exportFolder.claim(CHANGE_LOG_NAME);
    renameSync(getPartFilePath(path), path);
    // When: the person saves it before the export has noted it as finished
    writeFileSync(path, "Zeit;Was\r\nmeine Zeile\r\n");
    exportFolder.finish("changeLog", "done");
    // Then: the export does not take their file for its own
    expect(exportFolder.isChanged(CHANGE_LOG_NAME)).toBe(true);
    expect(() => exportFolder.requireUnchanged(CHANGE_LOG_NAME)).toThrow("media/export.changedFileInFolder");
  });

  it("leaves the new file its stamp if nobody touched it", () => {
    const exportFolder = createFolder();
    const path = join(folder, CHANGE_LOG_NAME);
    writeFileSync(getPartFilePath(path), "Zeit;Was\r\n");
    exportFolder.claim(CHANGE_LOG_NAME);
    renameSync(getPartFilePath(path), path);
    exportFolder.finish("changeLog", "done");
    expect(exportFolder.isChanged(CHANGE_LOG_NAME)).toBe(false);
  });
});
