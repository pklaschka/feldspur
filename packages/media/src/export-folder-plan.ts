/**
 * What a running export does in its folder: which files it writes, which it keeps from the last export and which it
 * takes out, and how much space that needs. `export-plan.ts` predicts the same for the UI from the project's settings.
 */
import type { ReusableFileKeys, ProjectStore } from "@feldspur/core";
import type { ExportFileKind } from "./export-files.ts";
import { canKeepFile, getKeepableFiles, type ExportFolderState, type KeepableFiles } from "./export-keep.ts";
import { getFileChoiceSettings, type ExportOptions } from "./export-options.ts";
import { getExportNames, getLeftoverFileNames, isCopyInFolder, type ExportNames } from "./export-plan.ts";
import { getChosenKinds } from "./export-settings.ts";
import { getMontageVideoSpaceNeeds, getOtherFilesSpaceNeed, type SpaceNeed } from "./export-space.ts";
import type { ExportJob } from "./export-writers.ts";
import { DEFAULT_FORMAT } from "./layout.ts";
import type { SessionTranscript } from "./session-transcript.ts";

/** What an export does in its folder, decided before the first change. */
export interface FolderPlan {
  exportNames: ExportNames;
  keepableFiles: KeepableFiles;
  /** The last export in this folder, as far as its files may be kept; undefined with `rewriteAll`. */
  reusableState: ExportFolderState | undefined;
  /** Of the files that can be kept (`KeepableFiles`), those that are. */
  kindsToKeep: (keyof ReusableFileKeys)[];
  leftoverFileNames: string[];
}

/** The files that are kept: nothing about them changed, and nobody touched them. */
export function getKindsToKeep(
  { exportNames, keepableFiles, reusableState }: Omit<FolderPlan, "kindsToKeep" | "leftoverFileNames">,
  outDir: string,
): (keyof ReusableFileKeys)[] {
  const { reusableFileKeys } = keepableFiles;
  return (Object.keys(reusableFileKeys) as (keyof ReusableFileKeys)[]).filter((kind) => {
    const [fileName] = exportNames.fileNamesByKind.get(kind) ?? [];
    return fileName && canKeepFile(kind, fileName, outDir, reusableFileKeys, reusableState);
  });
}

/** Decides which files are written, which are kept and which are taken out. */
export function planFolder(
  store: ProjectStore,
  sessionTranscript: SessionTranscript,
  outDir: string,
  options: ExportOptions,
  appliedVolumes: ExportJob["appliedVolumes"],
): FolderPlan {
  const exportNames = getExportNames(store, sessionTranscript, getChosenKinds(getFileChoiceSettings(options)), {
    hasProjectFile: options.projectFile !== false,
  });
  const keepableFiles = getKeepableFiles(
    store,
    sessionTranscript,
    exportNames.base,
    { appliedVolumes, originalStates: options.originalStates },
    exportNames.fileNamesByKind.has("montageVideo")
      ? {
          format: options.format ?? DEFAULT_FORMAT,
          audioMix: options.audioMix ?? "all",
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
  return {
    ...basis,
    kindsToKeep: getKindsToKeep(basis, outDir),
    leftoverFileNames: getLeftoverFileNames(exportNames, options.previousExport?.files ?? []),
  };
}

/** The names of the files an export creates anew, as far as that can be told before reading the copies. */
export function getFileNamesToWrite({ exportNames, kindsToKeep, reusableState }: FolderPlan, outDir: string): string[] {
  const keptCopyPaths = new Set(
    exportNames.copies.filter((copy) => isCopyInFolder(copy, outDir, reusableState)).map((copy) => copy.path),
  );
  return [...exportNames.fileNamesByKind]
    .filter(([kind]) => !(kindsToKeep as ExportFileKind[]).includes(kind))
    .flatMap(([, fileNames]) => fileNames)
    .filter((fileName) => !keptCopyPaths.has(fileName));
}

/** How much space the files need that are created anew. */
export async function getSpaceNeeds(
  sessionTranscript: SessionTranscript,
  outDir: string,
  { exportNames }: FolderPlan,
  fileNamesToWrite: readonly string[],
  options: ExportOptions,
): Promise<SpaceNeed[]> {
  const namesToWrite = new Set(fileNamesToWrite);
  const isVideoWritten = exportNames.fileNamesByKind.get("montageVideo")?.some((name) => namesToWrite.has(name));
  const copyBytes = exportNames.copies
    .filter((copy) => namesToWrite.has(copy.path))
    .reduce((byteSum, copy) => byteSum + copy.source.sizeBytes, 0);
  return [
    getOtherFilesSpaceNeed(outDir),
    { dir: outDir, bytes: copyBytes, forWhat: "originals" },
    ...(isVideoWritten
      ? await getMontageVideoSpaceNeeds(sessionTranscript, outDir, {
          format: options.format ?? DEFAULT_FORMAT,
          deviceTracks: options.deviceTracks === true,
          cacheDir: options.cacheDir,
          sizeFactor: options.montageSizeFactor ?? 1,
        })
      : []),
  ];
}
