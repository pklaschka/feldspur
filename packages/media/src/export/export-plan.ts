/**
 * What an export of a session does with each file: write it, leave it in the folder, take it out. Read-only; the export
 * itself runs in `export.ts` with the same plan, so that the list in the room “Ausgabe” (`getSessionExportOverview`,
 * `apps/desktop/src/main/`) announces what then happens.
 */
import { type ExportRecord, type ExportSettings, type Id, type ProjectStore, ReusableFileKeys } from "@feldspur/core";
import { getKnownAppliedVolumes } from "../analysis/index.ts";
import { createProtectionCheck, getOwnFileNames, type ProtectionCheck } from "./folder/index.ts";
import {
  createSessionTranscriptForExport,
  getAudioMixSetting,
  getChosenExportFileKinds,
  getMontageFormat,
} from "./export-settings.ts";
import type { FileState } from "../import/index.ts";
import { isSamePath } from "../same-path.ts";
import {
  EXPORT_FILE_KINDS,
  type ExportFileKind,
  getExportFileKind,
  type PlannedExportFile,
} from "./export-files.shared.ts";
import type { ExportFolderState } from "./export-folder-state.ts";
import type { SessionTranscript } from "../session-transcript/index.shared.ts";
import { getExportNames, getFileSizeBytes, getLeftoverFileNames, isCopyInFolder } from "./export-names.ts";
import { canKeepFile, getKeepableFiles } from "./last-export/index.ts";
import { getOutPath, type OriginalCopy } from "./writing/index.ts";

/** What `planExportFiles` needs besides the session. */
export interface ExportPlanOptions {
  /** The settings the next export would use. */
  exportSettings: ExportSettings;
  /** The session's last export; null if there is none. */
  lastExport: ExportRecord | null;
  /** The session's folder the next export would write; null while no export folder is chosen. */
  sessionExportFolder: string | null;
  /** The session as the export with these settings would tell it, if the caller has it already. */
  sessionTranscript?: SessionTranscript;
  /** What the check of the originals before the export will probably find, for the companion log. */
  originalStates?: ReadonlyMap<Id, FileState>;
}

/** The folder the next export would write, as the last one left it. */
interface LastFolder {
  folder: string;
  /** undefined: the last export went elsewhere, or there was none. */
  state: ExportFolderState | undefined;
  isProtected: ProtectionCheck;
}

/**
 * One row per kind of file, in the order of `EXPORT_FILE_KINDS`. Sizes come from the files in the folder. Where a
 * montage video or copies of the originals are written instead of kept, the size is null: estimating it is up to the
 * caller, because it depends on what this computer learned.
 *
 * “originals” counts as `keep` if every copy can be kept; the copy of the project file next to them is always fresh.
 */
export function planExportFiles(
  store: ProjectStore,
  sessionId: Id,
  { exportSettings, lastExport, sessionExportFolder, sessionTranscript, originalStates }: ExportPlanOptions,
): PlannedExportFile[] {
  const { exportNames, reusableFileKeys } = getNextExport(
    store,
    sessionId,
    { exportSettings, originalStates },
    sessionTranscript,
  );
  const lastFolder: LastFolder | null =
    sessionExportFolder === null
      ? null
      : {
          folder: sessionExportFolder,
          state: lastExport && isSamePath(lastExport.folder, sessionExportFolder) ? lastExport : undefined,
          isProtected: createProtectionCheck(store),
        };
  const leftoverFileNames = lastFolder
    ? getLeftoverFileNames(exportNames, getOwnFileNames(exportNames, lastFolder.folder, lastFolder.state))
    : [];
  const planFile = (exportFileKind: ExportFileKind): Pick<PlannedExportFile, "nextAction" | "sizeBytes"> => {
    const fileNames = exportNames.fileNamesByExportFileKind.get(exportFileKind);
    if (!lastFolder) return { nextAction: fileNames ? "write" : "none", sizeBytes: null };
    if (fileNames) return planChosenFile(exportFileKind, fileNames, exportNames.copies, reusableFileKeys, lastFolder);
    const leftoverPaths = leftoverFileNames
      .filter((fileName) => getExportFileKind(fileName) === exportFileKind)
      .map((fileName) => getOutPath(lastFolder.folder, fileName));
    return planUnchosenFile(leftoverPaths, lastFolder.isProtected);
  };
  return (Object.keys(EXPORT_FILE_KINDS) as ExportFileKind[]).map((exportFileKind) => ({
    exportFileKind,
    isChosen: exportNames.fileNamesByExportFileKind.has(exportFileKind),
    ...planFile(exportFileKind),
    isSizeEstimated: false,
  }));
}

/** What the next export does with a chosen kind of file, and how large it is in the folder. */
function planChosenFile(
  exportFileKind: ExportFileKind,
  fileNames: readonly string[],
  copies: readonly OriginalCopy[],
  reusableFileKeys: ReusableFileKeys,
  { folder, state }: LastFolder,
): Pick<PlannedExportFile, "nextAction" | "sizeBytes"> {
  const sizes = fileNames.map((fileName) =>
    state?.files.includes(fileName) ? getFileSizeBytes(getOutPath(folder, fileName)) : null,
  );
  const areAllThere = sizes.length > 0 && !sizes.includes(null);
  const canBeKept =
    exportFileKind === "originals"
      ? copies.length > 0 && copies.every((copy) => isCopyInFolder(copy, folder, state))
      : exportFileKind in reusableFileKeys &&
        canKeepFile(exportFileKind as keyof ReusableFileKeys, fileNames[0]!, folder, reusableFileKeys, state);
  // A video or copies that are created again can come out much larger or smaller than those in the folder: the caller
  // estimates them.
  const isSizeUnknown = !canBeKept && (exportFileKind === "montageVideo" || exportFileKind === "originals");
  return {
    nextAction: canBeKept ? "keep" : "write",
    sizeBytes: areAllThere && !isSizeUnknown ? sizes.reduce<number>((byteSum, size) => byteSum + (size ?? 0), 0) : null,
  };
}

/**
 * What the next export does with a kind of file that is not chosen: remove the files of that kind that are in the
 * folder.
 */
function planUnchosenFile(
  leftoverPaths: readonly string[],
  isProtected: ProtectionCheck,
): Pick<PlannedExportFile, "nextAction" | "sizeBytes"> {
  const sizes = leftoverPaths
    .filter((path) => !isProtected(path))
    .map(getFileSizeBytes)
    .filter((size) => size !== null);
  return sizes.length
    ? { nextAction: "remove", sizeBytes: sizes.reduce((byteSum, size) => byteSum + size, 0) }
    : { nextAction: "none", sizeBytes: null };
}

/** What the next export would write in a session with these settings: names, and the keys of the files that can be kept. */
function getNextExport(
  store: ProjectStore,
  sessionId: Id,
  { exportSettings, originalStates }: Pick<ExportPlanOptions, "exportSettings" | "originalStates">,
  sessionTranscript: SessionTranscript = createSessionTranscriptForExport(store, sessionId, exportSettings),
) {
  const exportNames = getExportNames(store, sessionTranscript, getChosenExportFileKinds(exportSettings), {
    hasProjectFile: true,
  });
  // The app always has the overlays drawn.
  const montageVideoOptions = exportSettings.video
    ? {
        format: getMontageFormat(exportSettings),
        audioMixSetting: getAudioMixSetting(exportSettings),
        deviceTracks: exportSettings.deviceTracks,
        hasOverlays: true,
      }
    : null;
  const { reusableFileKeys } = getKeepableFiles(
    store,
    sessionTranscript,
    exportNames.base,
    { appliedVolumes: getKnownAppliedVolumes(store, sessionId), originalStates },
    montageVideoOptions,
  );
  return { exportNames, reusableFileKeys };
}
