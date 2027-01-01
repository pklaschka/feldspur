/**
 * What a running export does in its folder: which files it writes, which it keeps from the last export and which it
 * takes out, and how much space that needs. `export-plan.ts` predicts the same for the UI from the project's settings.
 */
import type { AppliedVolume, Id, ProjectStore, ReusableFileKeys } from "@feldspur/core";
import { getFileChoiceSettings, type ExportOptions } from "../export-options.ts";
import { getOwnFileNames } from "./export-ownership.ts";
import { getChosenExportFileKinds } from "../export-settings.ts";
import { getMontageVideoSpaceNeeds, getOtherFilesSpaceNeed, type SpaceNeed } from "./export-space.ts";
import type { ExportFileKind } from "../export-files.shared.ts";
import type { ExportFolderState } from "../export-folder-state.ts";
import { type ExportNames, getExportNames, getLeftoverFileNames, isCopyInFolder } from "../export-names.ts";
import { DEFAULT_FORMAT } from "../../montage/index.shared.ts";
import type { SessionTranscript } from "../../session-transcript/index.shared.ts";
import { canKeepFile, getKeepableFiles, type KeepableFiles } from "../last-export/index.ts";

/** What an export does in its folder, decided before the first change. */
export interface FolderPlan {
  exportNames: ExportNames;
  keepableFiles: KeepableFiles;
  /** The last export in this folder, as far as its files may be kept; undefined with `rewriteAll`. */
  reusableState: ExportFolderState | undefined;
  /** Of the files that can be kept (`KeepableFiles`), those that are. */
  exportFileKindsToKeep: (keyof ReusableFileKeys)[];
  /** The files in the folder that Feldspur wrote (`getOwnFileNames`): only they may be replaced or taken out. */
  ownFileNames: string[];
  leftoverFileNames: string[];
}

/** The files that are kept: nothing about them changed, and nobody touched them. */
export function getExportFileKindsToKeep(
  { exportNames, keepableFiles, reusableState }: Pick<FolderPlan, "exportNames" | "keepableFiles" | "reusableState">,
  outFolder: string,
): (keyof ReusableFileKeys)[] {
  const { reusableFileKeys } = keepableFiles;
  return (Object.keys(reusableFileKeys) as (keyof ReusableFileKeys)[]).filter((exportFileKind) => {
    const [fileName] = exportNames.fileNamesByExportFileKind.get(exportFileKind) ?? [];
    return fileName && canKeepFile(exportFileKind, fileName, outFolder, reusableFileKeys, reusableState);
  });
}

/** Decides which files are written, which are kept and which are taken out. */
export function planFolder(
  store: ProjectStore,
  sessionTranscript: SessionTranscript,
  outFolder: string,
  options: ExportOptions,
  appliedVolumes: Map<Id, AppliedVolume | null>,
): FolderPlan {
  const exportNames = getExportNames(
    store,
    sessionTranscript,
    getChosenExportFileKinds(getFileChoiceSettings(options)),
    {
      hasProjectFile: options.projectFile !== false,
    },
  );
  const keepableFiles = getKeepableFiles(
    store,
    sessionTranscript,
    exportNames.base,
    { appliedVolumes, originalStates: options.originalStates },
    exportNames.fileNamesByExportFileKind.has("montageVideo")
      ? {
          format: options.format ?? DEFAULT_FORMAT,
          audioMixSetting: options.audioMixSetting ?? "all",
          deviceTracks: options.deviceTracks === true,
          hasOverlays: options.overlay !== undefined,
        }
      : null,
  );
  const basis = {
    exportNames,
    keepableFiles,
    reusableState: options.rewriteAll ? undefined : options.previousExport,
  };
  const ownFileNames = getOwnFileNames(exportNames, outFolder, options.previousExport);
  return {
    ...basis,
    exportFileKindsToKeep: getExportFileKindsToKeep(basis, outFolder),
    ownFileNames,
    leftoverFileNames: getLeftoverFileNames(exportNames, ownFileNames),
  };
}

/** The names of the files an export writes instead of keeping, as far as that can be told before reading the copies. */
export function getFileNamesToWrite(
  { exportNames, exportFileKindsToKeep, reusableState }: FolderPlan,
  outFolder: string,
): string[] {
  const keptCopyPaths = new Set(
    exportNames.copies.filter((copy) => isCopyInFolder(copy, outFolder, reusableState)).map((copy) => copy.path),
  );
  return [...exportNames.fileNamesByExportFileKind]
    .filter(([exportFileKind]) => !(exportFileKindsToKeep as ExportFileKind[]).includes(exportFileKind))
    .flatMap(([, fileNames]) => fileNames)
    .filter((fileName) => !keptCopyPaths.has(fileName));
}

/** How much space the files need that are written instead of kept. */
export async function getSpaceNeeds(
  sessionTranscript: SessionTranscript,
  outFolder: string,
  { exportNames }: FolderPlan,
  fileNamesToWrite: readonly string[],
  options: ExportOptions,
): Promise<SpaceNeed[]> {
  const namesToWrite = new Set(fileNamesToWrite);
  const isVideoWritten = exportNames.fileNamesByExportFileKind
    .get("montageVideo")
    ?.some((name) => namesToWrite.has(name));
  const copyBytes = exportNames.copies
    .filter((copy) => namesToWrite.has(copy.path))
    .reduce((byteSum, copy) => byteSum + copy.source.sizeBytes, 0);
  return [
    getOtherFilesSpaceNeed(outFolder),
    { folder: outFolder, bytes: copyBytes, forWhat: "originals" },
    ...(isVideoWritten
      ? await getMontageVideoSpaceNeeds(sessionTranscript, outFolder, {
          format: options.format ?? DEFAULT_FORMAT,
          deviceTracks: options.deviceTracks === true,
          cacheFolder: options.cacheFolder,
          sizeFactor: options.montageSizeFactor ?? 1,
        })
      : []),
  ];
}
