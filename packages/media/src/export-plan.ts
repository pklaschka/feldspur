/**
 * What an export of a session does with each file: write it, leave it in the folder, take it out. Read-only; the export
 * itself runs in `export.ts` with the same plan, so that the list in the room “Ausgabe” (`getSessionExportOverview`,
 * `apps/desktop/src/main/`) announces what then happens.
 */
import { statSync } from "node:fs";
import {
  ReusableFileKeys,
  type ExportRecord,
  type ExportSettings,
  type Id,
  type ProjectStore,
  type Source,
} from "@feldspur/core";
import { getKnownAppliedVolumes } from "./analyze.ts";
import { EXPORT_FILE_KINDS, getExportFileKind, type ExportFileKind, type PlannedExportFile } from "./export-files.ts";
import { canFileStay, getKeepableFiles, type ExportFolderState } from "./export-keep.ts";
import {
  EXPORT_FILE_KINDS_IN_WRITING_ORDER,
  EXPORT_FILE_NAME_BY_KIND,
  getBaseName,
  getProjectFileName,
} from "./export-names.ts";
import { createProtectionCheck, type ProtectionCheck } from "./export-protection.ts";
import { getOutPath } from "./export-write.ts";
import type { FileState } from "./integrity.ts";
import { toValidMontageFormat } from "./layout.ts";
import { isSamePath } from "./same-path.ts";
import { planOriginals, type OriginalCopy } from "./originals-copy.ts";
import { createSessionTranscript, getSessionTranscriptOptions, type SessionTranscript } from "./session-transcript.ts";

/** What `planExportFiles` needs besides the session. */
export interface ExportPlanOptions {
  /** The settings the next export would use. */
  settings: ExportSettings;
  /** The session's last export; null if there is none. */
  lastExport: ExportRecord | null;
  /** The session's folder the next export would write; null while no export folder is chosen. */
  sessionExportDir: string | null;
  /** The session as the export with these settings would tell it, if the caller has it already. */
  sessionTranscript?: SessionTranscript;
  /** What the check of the originals before the export will probably find, for the companion log. */
  originalStates?: ReadonlyMap<Id, FileState>;
}

/** The files of one export by name. */
export interface ExportNames {
  /** Common name prefix (`getBaseName`), also the document name in MAXQDA. */
  base: string;
  /** Names per kind, only of the kinds that are part of the export, in the order of writing. */
  fileNamesByKind: ReadonlyMap<ExportFileKind, readonly string[]>;
  /** The copies of the originals; empty without them. */
  copies: OriginalCopy[];
  /** Name of the project file's copy; null without it. */
  projectFileName: string | null;
}

/** Names of all files an export with these kinds writes. */
export function getExportNames(
  store: ProjectStore,
  sessionTranscript: SessionTranscript,
  chosenKinds: ReadonlySet<ExportFileKind>,
  options: { hasProjectFile: boolean },
): ExportNames {
  const base = getBaseName(store, sessionTranscript);
  const hasOriginals = chosenKinds.has("originals");
  // Copies of the originals (issue #208): all sources of the session, as in the companion log.
  const copies = hasOriginals ? planOriginals(sessionTranscript.input.sources, sessionTranscript.input.devices) : [];
  // With the originals also the project file (Zuri 27.11.2026): raw material and working state then lie together.
  const projectFileName = hasOriginals && options.hasProjectFile ? getProjectFileName(store) : null;
  const originalsNames = [...copies.map((copy) => copy.path), ...(projectFileName ? [projectFileName] : [])];
  return {
    base,
    copies,
    projectFileName,
    fileNamesByKind: new Map(
      EXPORT_FILE_KINDS_IN_WRITING_ORDER.filter((kind) => chosenKinds.has(kind)).map((kind) => [
        kind,
        kind === "originals" ? originalsNames : [EXPORT_FILE_NAME_BY_KIND[kind](base)],
      ]),
    ),
  };
}

/** The files the last export left in the folder that this one does not write, by kind of what they are now. */
export function getLeftoverFileNames(exportNames: ExportNames, lastFileNames: readonly string[]): string[] {
  const plannedFileNames = new Set([...exportNames.fileNamesByKind.values()].flat());
  // What an export with other settings would have written here, also if no record says so (after a crash).
  const possibleFileNames = EXPORT_FILE_KINDS_IN_WRITING_ORDER.filter((kind) => kind !== "originals").map((kind) =>
    EXPORT_FILE_NAME_BY_KIND[kind](exportNames.base),
  );
  return [...new Set([...lastFileNames, ...possibleFileNames])].filter((fileName) => !plannedFileNames.has(fileName));
}

/** Whether the settings include a kind of file. */
function isKindChosen(kind: ExportFileKind, settings: ExportSettings): boolean {
  switch (kind) {
    case "sessionTranscript":
    case "documentVariables":
    case "companionLog":
      return true;
    case "montageVideo":
      return settings.video;
    case "viewer":
      return settings.video && settings.viewer;
    case "checksumList":
      return settings.manifest;
    case "editList":
      return settings.resolve;
    default:
      return settings[kind];
  }
}

/** Size of a file in bytes; null if it is not there. */
function getFileSizeBytes(path: string): number | null {
  try {
    const stats = statSync(path);
    return stats.isFile() ? stats.size : null;
  } catch {
    return null;
  }
}

/** Whether a copy of the last export still counts, as far as can be told without reading it (see `copyOriginals`). */
export function isCopyInFolder(
  { source, path }: { source: Pick<Source, "sizeBytes">; path: string },
  outDir: string,
  lastExportState: ExportFolderState | undefined,
): boolean {
  return (
    lastExportState !== undefined &&
    lastExportState.files.includes(path) &&
    getFileSizeBytes(getOutPath(outDir, path)) === source.sizeBytes
  );
}

/** The folder the next export would write, as the last one left it. */
interface LastFolder {
  dir: string;
  /** undefined: the last export went elsewhere, or there was none. */
  state: ExportFolderState | undefined;
  isProtected: ProtectionCheck;
}

/** What the next export does with a chosen kind of file, and how large it is in the folder. */
function planChosenFile(
  kind: ExportFileKind,
  fileNames: readonly string[],
  copies: readonly OriginalCopy[],
  reusableFileKeys: ReusableFileKeys,
  { dir, state }: LastFolder,
): Pick<PlannedExportFile, "nextAction" | "sizeBytes"> {
  const sizes = fileNames.map((fileName) =>
    state?.files.includes(fileName) ? getFileSizeBytes(getOutPath(dir, fileName)) : null,
  );
  const areAllThere = sizes.length > 0 && !sizes.includes(null);
  const staysInFolder =
    kind === "originals"
      ? copies.length > 0 && copies.every((copy) => isCopyInFolder(copy, dir, state))
      : kind in reusableFileKeys &&
        canFileStay(kind as keyof ReusableFileKeys, fileNames[0]!, dir, reusableFileKeys, state);
  // A video or copies that are created anew can come out much larger or smaller than those in the folder: the caller
  // estimates them.
  const isSizeUnknown = !staysInFolder && (kind === "montageVideo" || kind === "originals");
  return {
    nextAction: staysInFolder ? "keep" : "write",
    sizeBytes: areAllThere && !isSizeUnknown ? sizes.reduce<number>((byteSum, size) => byteSum + (size ?? 0), 0) : null,
  };
}

/** What the next export does with a kind of file that is not chosen: take out what lies there of it. */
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

/** What the next export would write in a session with these settings: names, and the keys of the files that can stay. */
function getNextExport(
  store: ProjectStore,
  sessionId: Id,
  { settings, originalStates }: Pick<ExportPlanOptions, "settings" | "originalStates">,
  sessionTranscript: SessionTranscript = createSessionTranscript(
    store,
    sessionId,
    getSessionTranscriptOptions(store, sessionId, settings.realtime ? "realtime" : "episodes"),
  ),
) {
  const chosenKinds = new Set(
    (Object.keys(EXPORT_FILE_KINDS) as ExportFileKind[]).filter((kind) => isKindChosen(kind, settings)),
  );
  const exportNames = getExportNames(store, sessionTranscript, chosenKinds, { hasProjectFile: true });
  // The same as the app hands to `exportSession`; the overlays are always drawn there.
  const montageVideoOptions = settings.video
    ? {
        format: toValidMontageFormat({
          height: settings.videoHeight,
          fps: settings.videoFps,
          quality: settings.videoQuality,
        }),
        audioMix: settings.mixAudio ? ("all" as const) : ("main" as const),
        deviceTracks: settings.deviceTracks,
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

/**
 * One row per kind of file, in the order of `EXPORT_FILE_KINDS`. Sizes come from the files in the folder. Where a
 * montage video or copies of the originals are written anew, the size is null: estimating it is the caller's, because
 * it depends on what this computer learned.
 *
 * “originals” counts as `keep` if every copy can stay; the copy of the project file next to them is always fresh.
 */
export function planExportFiles(
  store: ProjectStore,
  sessionId: Id,
  { settings, lastExport, sessionExportDir, sessionTranscript, originalStates }: ExportPlanOptions,
): PlannedExportFile[] {
  const { exportNames, reusableFileKeys } = getNextExport(
    store,
    sessionId,
    { settings, originalStates },
    sessionTranscript,
  );
  const lastFolder: LastFolder | null =
    sessionExportDir === null
      ? null
      : {
          dir: sessionExportDir,
          state: lastExport && isSamePath(lastExport.dir, sessionExportDir) ? lastExport : undefined,
          isProtected: createProtectionCheck(store),
        };
  const leftoverFileNames = getLeftoverFileNames(exportNames, lastFolder?.state?.files ?? []);
  const planFile = (kind: ExportFileKind): Pick<PlannedExportFile, "nextAction" | "sizeBytes"> => {
    const fileNames = exportNames.fileNamesByKind.get(kind);
    if (!lastFolder) return { nextAction: fileNames ? "write" : "none", sizeBytes: null };
    if (fileNames) return planChosenFile(kind, fileNames, exportNames.copies, reusableFileKeys, lastFolder);
    const leftoverPaths = leftoverFileNames
      .filter((fileName) => getExportFileKind(fileName) === kind)
      .map((fileName) => getOutPath(lastFolder.dir, fileName));
    return planUnchosenFile(leftoverPaths, lastFolder.isProtected);
  };
  return (Object.keys(EXPORT_FILE_KINDS) as ExportFileKind[]).map((kind) => ({
    kind,
    isChosen: exportNames.fileNamesByKind.has(kind),
    ...planFile(kind),
    isSizeEstimated: false,
  }));
}
