/**
 * Which files in a session's export folder count as written by Feldspur (`packages/media/src/export/folder/export-ownership.ts`): only
 * those an export may replace or take out.
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ReusableFileKeys } from "@feldspur/core";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { COMPANION_LOG_START } from "../../../src/export/documents/companion-log.ts";
import { createForeignFileCheck, getOwnFileNames } from "../../../src/export/folder/export-ownership.ts";
import { MANIFEST_NAME, README_NAME } from "../../../src/dataset/dataset.shared.ts";
import type { ExportFolderState } from "../../../src/export/export-folder-state.ts";
import type { ExportNames } from "../../../src/export/export-names.ts";

const BASE_NAME = "2026-09-14_Testmarkt";
const VARIABLES_NAME = `${BASE_NAME}_Variablen.xlsx`;
const COMPANION_LOG_NAME = `${BASE_NAME}_Begleitprotokoll.csv`;
const VIDEO_NAME = `${BASE_NAME}.mp4`;
const VIEWER_NAME = `${BASE_NAME}.html`;
const COPY_NAME = "Originale/Kamera/V-01_C0001.MP4";
const GENERATOR_MARK = '<!doctype html><meta name="generator" content="Feldspur">';
const CHECKSUM = "0".repeat(64);

describe("Files of its own in an export folder", () => {
  let outFolder: string;
  const writeFiles = (contentByFileName: Record<string, string>) => {
    for (const [fileName, content] of Object.entries(contentByFileName))
      writeFileSync(join(outFolder, fileName), content);
  };
  const writeChecksumList = (listedFileNames: readonly string[]) =>
    writeFiles({ [MANIFEST_NAME]: listedFileNames.map((fileName) => `${CHECKSUM}  ${fileName}\n`).join("") });
  beforeEach(() => {
    outFolder = mkdtempSync(join(tmpdir(), "feldspur-ownership-"));
  });
  afterEach(() => rmSync(outFolder, { recursive: true, force: true }));

  it("are the ones the record of the last export names, and no others with a name of the export", () => {
    // Given: a folder with a LIESMICH of the person next to an export without one
    writeFiles({ [VARIABLES_NAME]: "xlsx", [README_NAME]: GENERATOR_MARK });
    const lastExport = createLastExport({ files: [VARIABLES_NAME, VIDEO_NAME] });
    // Then: the record counts, also for a file that is gone; what a file says about itself does not
    expect(getOwnFileNames(createExportNames(), outFolder, lastExport)).toEqual([VARIABLES_NAME, VIDEO_NAME]);
  });

  it("are none after an export that ended before its first file", () => {
    writeFiles({ [VARIABLES_NAME]: "xlsx", [README_NAME]: GENERATOR_MARK });
    const lastExport = createLastExport({ isIncomplete: true });
    expect(getOwnFileNames(createExportNames(), outFolder, lastExport)).toEqual([]);
  });

  it.each`
    lastExport              | whatTheProjectRemembers
    ${undefined}            | ${"no export"}
    ${createLastExport({})} | ${"a finished export from before it remembered the files"}
  `(
    "are, if the project remembers $whatTheProjectRemembers, those of the export's checksum list that have a name of this export",
    ({ lastExport }: { lastExport: ExportFolderState | undefined }) => {
      // Given: the checksum list of an export, which someone extended by a file of their own
      const listedFileNames = [VARIABLES_NAME, VIDEO_NAME, COPY_NAME, "Codierung.mx24"];
      writeChecksumList(listedFileNames);
      // Then: the copies only count if this export writes copies under these names
      expect(getOwnFileNames(createExportNames(), outFolder, lastExport)).toEqual([
        VARIABLES_NAME,
        VIDEO_NAME,
        MANIFEST_NAME,
      ]);
      expect(getOwnFileNames(createExportNames([COPY_NAME]), outFolder, lastExport)).toEqual([
        VARIABLES_NAME,
        VIDEO_NAME,
        COPY_NAME,
        MANIFEST_NAME,
      ]);
    },
  );

  it("are, without record and without the checksum list of an export, only those that say so themselves", () => {
    // Given: a checksum list of the person (it does not name the document variables), files with and without a mark
    writeChecksumList([VIDEO_NAME]);
    writeFiles({
      [VARIABLES_NAME]: "xlsx",
      [COMPANION_LOG_NAME]: `${COMPANION_LOG_START};…`,
      [VIEWER_NAME]: GENERATOR_MARK,
      [README_NAME]: "<!doctype html><title>Meine Hinweise</title>",
      [VIDEO_NAME]: "mp4",
    });
    // Then: the video and the person's LIESMICH and checksum list are not Feldspur's
    expect(getOwnFileNames(createExportNames(), outFolder, undefined)).toEqual([
      VARIABLES_NAME,
      COMPANION_LOG_NAME,
      VIEWER_NAME,
    ]);
  });

  it("are told from the person's as the system compares names, and only where a file lies", () => {
    writeFiles({ [README_NAME]: "mine", [VIDEO_NAME]: "mp4" });
    const isForeignFile = createForeignFileCheck(outFolder, [VIDEO_NAME.toUpperCase()]);
    expect(isForeignFile(README_NAME)).toBe(true);
    expect(isForeignFile(VIDEO_NAME)).toBe(false);
    expect(isForeignFile(VIEWER_NAME)).toBe(false);
  });
});

/** The names of the next export into the folder; only what `getOwnFileNames` reads of them. */
function createExportNames(originalsNames: readonly string[] = []): ExportNames {
  return {
    base: BASE_NAME,
    fileNamesByExportFileKind: new Map(originalsNames.length ? [["originals", originalsNames]] : []),
    copies: [],
    projectFileName: null,
  };
}

function createLastExport(lastExport: Partial<ExportFolderState>): ExportFolderState {
  return {
    files: [],
    reusableFileKeys: ReusableFileKeys.parse({}),
    fileStamps: {},
    ...lastExport,
  };
}
