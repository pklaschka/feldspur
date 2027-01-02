/**
 * All errors of the app as a type: code and values. The UI uses it to require a text for every code
 * (`apps/desktop/src/renderer/errors/texts.ts`). When a module registers new errors (`defineErrors`,
 * `packages/core/src/errors.ts`), its type is added here or to its package's list;
 * `apps/desktop/test/error-texts.test.tsx` checks that none is missing.
 *
 * Types only: the UI also imports this file.
 */
import type { CoreErrors } from "@feldspur/core/error-codes";
import type { MediaErrors } from "@feldspur/media/error-codes";
import type {
  AnchorsErrors,
  DecisionsErrors,
  DeviceClockErrors,
  TypedTimesErrors,
} from "../main/time-evidence/index.ts";
import type { BackupErrors, CitationErrors, FollowUpsErrors, ResearchersErrors } from "../main/project/index.ts";
import type {
  EditsErrors,
  EpisodesErrors,
  NotesErrors,
  RecordingTranscriptErrors,
  SessionErrors,
  SessionMoveErrors,
} from "../main/session/index.ts";
import type { DevicesErrors, FileCheckRunErrors, SourcesErrors } from "../main/material/index.ts";
import type { DiaryErrors, PageImagesErrors, ScanPagesErrors } from "../main/diary/index.ts";
import type {
  ExportFolderCheckRunErrors,
  ExportRendererBridgeErrors,
  ExportRunErrors,
  ProjectExportErrors,
} from "../main/export/index.ts";
import type {
  BackupIpcErrors,
  DeviceClockIpcErrors,
  ProjectIpcErrors,
  ReviewIpcErrors,
  SessionsIpcErrors,
  SyncIpcErrors,
} from "../main/ipc/index.ts";
import type { FileManagerErrors } from "../main/file-manager/index.ts";
import type { OpenProjectErrors } from "../main/open-project.ts";
import type { ProjectLifecycleErrors } from "../main/project-lifecycle/index.ts";
import type { SharedCitationErrors } from "./citation.ts";
import type { OriginalsErrors } from "../main/originals/index.ts";
import type { ContextErrors } from "../main/context/index.ts";

/** Errors registered by the main process and the shared files. */
export type MainErrors = AnchorsErrors &
  BackupErrors &
  CitationErrors &
  ContextErrors &
  DecisionsErrors &
  DevicesErrors &
  DiaryErrors &
  EditsErrors &
  EpisodesErrors &
  ExportRendererBridgeErrors &
  ExportRunErrors &
  FileManagerErrors &
  FollowUpsErrors &
  ProjectIpcErrors &
  BackupIpcErrors &
  DeviceClockIpcErrors &
  ReviewIpcErrors &
  ScanPagesErrors &
  SessionsIpcErrors &
  SyncIpcErrors &
  NotesErrors &
  OriginalsErrors &
  ExportFolderCheckRunErrors &
  PageImagesErrors &
  FileCheckRunErrors &
  ProjectExportErrors &
  ResearchersErrors &
  DeviceClockErrors &
  SessionErrors &
  SessionMoveErrors &
  SourcesErrors &
  OpenProjectErrors &
  ProjectLifecycleErrors &
  RecordingTranscriptErrors &
  TypedTimesErrors &
  SharedCitationErrors;

export type AllErrors = CoreErrors & MediaErrors & MainErrors;
