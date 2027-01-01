/**
 * What one export works with from its first file to its last: the state of the session at its start, where it goes, and
 * what its writers note for each other on the way.
 *
 * Context: put together by `prepareExportJob` (`export.ts`), used by the writers (`export-writers.ts`).
 */
import type { AppliedVolume, AudioAnalysis, Id, Person, ProjectStore } from "@feldspur/core";
import type { ExportFolder } from "./folder/index.ts";
import type { ExportOptions } from "./export-options.ts";
import type { ExportStills } from "./export-stills.ts";
import type { MontageResult } from "../montage/index.ts";
import type { ExportFolderState } from "./export-folder-state.ts";
import type { ExportNames } from "./export-names.ts";
import type { MontageFormat } from "../montage/index.shared.ts";
import type { SessionTranscript } from "../session-transcript/index.shared.ts";
import type { KeepableFiles } from "./last-export/index.ts";
import type { CopyResult } from "./writing/index.ts";

/** Everything the writers need: the state of the session at the start of the export, and where it goes. */
export interface ExportJob {
  store: ProjectStore;
  outFolder: string;
  exportOptions: ExportOptions;
  /** The options with their defaults. */
  format: MontageFormat;
  sessionTranscript: SessionTranscript;
  persons: Person[];
  analyses: AudioAnalysis[];
  appliedVolumes: Map<Id, AppliedVolume | null>;
  exportNames: ExportNames;
  keepableFiles: KeepableFiles;
  /** What the last export left in this folder; undefined if there was none or everything is to be written again. */
  reusableState: ExportFolderState | undefined;
  /** Checksums of the last export's copies nobody touched since (`getKnownChecksums`). */
  knownChecksums: ReadonlyMap<string, string>;
  stills: ExportStills;
  workFolder: string;
  folder: ExportFolder;
  /** Set once the montage video is rendered; null while there is none or if it was kept in the folder. */
  montageResult: MontageResult | null;
  /** Set once the originals are copied. */
  copyResult: CopyResult;
  /**
   * Checksums of the files as this export left them, by name, as far as they are known without reading a large file.
   * The person may save one of them while the montage video is still rendered: the checksum list then names the file
   * Feldspur wrote, not theirs. Otherwise the next export would take their work for Feldspur's and replace it.
   */
  checksumByFileName: Map<string, string>;
}
